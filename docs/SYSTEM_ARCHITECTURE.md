# RuralCare Bridge — System Architecture

## 1. Architectural Overview

RuralCare Bridge follows an **offline-first Progressive Web App (PWA) + modular REST API + relational PostgreSQL** architecture designed for intermittent rural connectivity (`RESEARCH_NOTES.md` §1, §2, §3).

```mermaid
flowchart TB
  subgraph Client["React 19 PWA Client (Browser)"]
    UI["Role Views: Patient / Health Worker / Doctor / Admin"]
    NetMon["Connectivity Monitor + Mode Hints"]
    Outbox["Sync Manager & Conflict UI"]
    IDB[("IndexedDB: Entities, Append-Only Obs, Outbox")]
    SW["Service Worker (App-Shell Cache)"]
    UI --> IDB
    UI --> NetMon
    Outbox <--> IDB
    SW --- UI
  end

  subgraph Server["Express + TypeScript API Server"]
    AuthMW["Auth & Server-Side RBAC Middleware"]
    RateMW["Login Rate Limiter & Security Headers"]
    SyncCtrl["/api/sync Push & Pull Engine"]
    ConsultCtrl["Consultation, Referral & Follow-up Controllers"]
    AdminCtrl["Demo Doctor Verification & Audit Controllers"]
    AIAdapter["Deterministic AI Mock Adapter (Draft Only)"]
    SyncCtrl --> AIAdapter
    AuthMW --> SyncCtrl
    AuthMW --> ConsultCtrl
    AuthMW --> AdminCtrl
  end

  subgraph DB["PostgreSQL 16"]
    PG[("Relational Store: UUIDs, Revisions, Idempotency, Append-Only Obs, AI Drafts")]
  end

  Outbox <-->|"HTTPS / JSON (GZIP optional) + Idempotency Keys"| AuthMW
  Server <-->|"Prisma 7 + @prisma/adapter-pg (pg pool)"| PG
```

---

## 2. Major Subsystems

### 2.1 React PWA Client (`client/src/`)
- **Role-Based Workspaces:** Renders navigation tailored to `patient`, `health_worker`, `doctor`, or `admin` based on server-issued session claims (used strictly for UI ergonomics; server enforces all authorization).
- **Offline-Ready Data Layer:** All intake mutations (patient registration, consent capture, symptom & vitals observations, consultation request creation) write to IndexedDB **first**, updating UI state immediately without waiting for network round-trips (`RESEARCH_NOTES.md` §2).
- **Connectivity Monitor:** Uses `navigator.onLine` and failed-fetch health probes to surface network status (`Offline`, `Slow/Degraded`, `Online`) and suggest consultation modes (`video`, `audio`, `text`, `asynchronous`), while never preventing a doctor from selecting any clinically required mode (`decisions.md` §3).
- **Simulated Media Workspace:** Provides UI shells for video, audio, text, and asynchronous modes with mandatory **`SIMULATED`** badges on video/audio views (`AGENTS.md`).

### 2.2 IndexedDB Queue (`client/src/offline/`)
- Stores normalized local caches (`patients`, `consent_records`, `consultation_requests`, `clinical_observations`, `doctor_notes`, `referrals`, `follow_ups`, `sync_conflicts`) plus an ordered `sync_outbox` queue.
- Assigns **client-generated UUIDv4** IDs and **per-mutation idempotency keys** at capture time so records can be created, referenced across tables (e.g., observation -> consultation_request), and safely retried offline.

### 2.3 Service Worker (`client/public/sw.js` or Vite PWA build)
- Precaches static app shell assets (HTML, JS bundles, CSS, icons, static EN/HI translation bundles) using a cache-first strategy for immutable hashed assets and network-first with offline fallback for navigation requests.
- **Explicitly excludes** authenticated clinical API payloads from generic HTTP response caching in the Service Worker; clinical data offline persistence is governed cleanly by IndexedDB so logout/session expiry can wipe sensitive local state predictably.
- Registers optional Background Sync (`sync` event) where supported, paired with foreground `online` listener and manual **"Sync Now"** button for browsers (e.g., iOS Safari) that lack Background Sync API support.

### 2.4 Express + TypeScript API (`server/src/`)
- **Security & Auth Layer:** `helmet` security headers, strict CORS allowlist, `express-rate-limit` on `/api/auth/login`, HTTP-only signed session/JWT cookies (or bearer token with strict expiry), password verification (`argon2`/`bcrypt`), and `requireRole(...)` + `requireVerifiedDoctor` middleware.
- **Sync Push/Pull Engine (`/api/sync/push`, `/api/sync/pull`):** Processes batched client mutations inside PostgreSQL transactions, checks `sync_idempotency_keys`, enforces `expected_revision` optimistic concurrency on mutable tables, inserts append-only `clinical_observations`, detects observation disagreements, and records `sync_conflicts` rather than silently overwriting.
- **Deterministic AI Mock Adapter (`server/src/ai/`):** Pure TypeScript module invoked server-side when a consultation request is synced/updated. Produces structured summary, missing-field prompts, and rule-based warning highlights into `ai_drafts`. Never writes to `doctor_notes`.
- **Patient & Worker Intake Endpoints (Phase 4):** `/api/patients` (facility-scoped search & registration), `/api/consents`, `/api/observations` (insert-only), and `/api/consultations` (consent-checked, idempotent via `sync_events`, `simulatedAttachmentsJson` metadata only).
- **Clinical & Admin Endpoints:** Consultation queue, mode selection, text/async messages, doctor-approved notes, structured referrals, follow-up tracking, in-app reminders, and fictional doctor verification.

### 2.5 PostgreSQL 16 Database
- Single relational source of truth using Prisma 7 (`@prisma/adapter-pg`) and versioned Prisma Migrate SQL migrations (`server/prisma/migrations/`).
- Enforces entity integrity, unique idempotency constraints, monotonic `revision` columns, immutable `clinical_observations` (no `UPDATE`/`DELETE` endpoints), and `audit_logs`.

---

## 3. Repository Layout (Phase 1+ Monorepo Workspaces)

```text
ruralcare-bridge/
├── docs/                     # Architecture & design specs
├── client/                   # React 19 + TypeScript + Vite + Tailwind PWA
│   ├── public/               # Static assets & service worker
│   ├── src/
│   │   ├── api/              # Typed API client & sync transport
│   │   ├── offline/          # IndexedDB schema, outbox & conflict helpers
│   │   ├── components/       # Accessible UI & role views
│   │   ├── i18n/             # Static EN/HI strings
│   │   └── types/            # Shared domain DTOs
│   └── .env.example          # Public client env template
├── server/                   # Express + TypeScript backend
│   ├── prisma/               # Prisma schema & migrations (ruralcare_dev)
│   ├── prisma.config.ts      # Prisma 7 datasource & migration config
│   ├── src/
│   │   ├── config/           # Zod-validated env config
│   │   ├── routes/           # Auth, sync, consultations, referrals, admin
│   │   ├── middleware/       # Auth, RBAC, rate limit, error handler
│   │   ├── services/         # Sync engine, conflict detector, reminders
│   │   ├── ai/               # Deterministic mock AI draft adapter
│   │   └── db/               # PrismaClient (@prisma/adapter-pg) & seeds
│   └── .env.example          # Server env template (no secrets)
└── package.json              # Root npm workspaces & concurrent dev scripts
```

---

## 4. Key Request Flows

1. **Offline Intake -> Sync:** React UI -> IndexedDB (`patients`, `consent_records`, `clinical_observations`, `consultation_requests`, `sync_outbox`) -> on reconnect -> `POST /api/sync/push` -> PostgreSQL transaction (idempotency check -> domain insert/update -> disagreement/conflict check -> AI draft trigger) -> Ack returned -> IndexedDB outbox items pruned and local cache updated with server `revision` & `server_seq`.
2. **Doctor Review -> Closure:** `GET /api/consultations/queue` -> Doctor selects mode (`PATCH /api/consultations/:id/mode`) -> Simulated session + optional messages -> Doctor submits note + referral + follow-up (`POST /api/consultations/:id/finalize`) -> Health Worker & Patient pull updates via `GET /api/sync/pull?since=...`.
