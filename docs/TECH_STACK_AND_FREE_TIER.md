# RuralCare Bridge — Tech Stack & Free-Tier Analysis

## 1. Zero-Cost & Tooling Constraints

Per `AGENTS.md`:
- **Zero cost:** No paid APIs, billing, hosting, SMS, or commercial video services.
- **No external AI or media SaaS:** Gemini API and Firebase are superseded (`RESEARCH_NOTES.md` §3). AI uses a local deterministic adapter; video/audio sessions are simulated in-browser.
- **No secrets in frontend code:** `.env.example` only; `.env` is gitignored.

## 2. Current Repository Baseline (Inspected in Phase 0)

- **Runtime observed locally:** Node `v24.13.0`, npm `11.6.2`, Docker (`/opt/homebrew/bin/docker`) available; `psql` / `postgres` CLI not installed directly in PATH.
- **Existing packages in `package.json`:** `react` (`^19.3.1`), `react-dom` (`^19.3.1`), `vite` (`^8.4.0`), `typescript` (`~6.0.3`), `eslint` (`^10.15.0`), `@vitejs/plugin-react` (`^6.3.0`).
- **Workspace layout (`client/` + `server/`):** `client/` holds the React 19 + Vite + Tailwind + React Router frontend; `server/` holds the Express + TypeScript + Zod + Prisma 7 backend connected to local PostgreSQL (`ruralcare_dev`).

---

## 3. Component-by-Component Stack, Free-Tier Limits & Local Fallbacks

| Layer | Chosen Tool | Role in System | Free-Tier Limits (Hosted Option) | Local Fallback (Primary Zero-Cost Dev/Demo) | Anything Needing Billing (Avoided) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Frontend Framework** | React 19 + TypeScript + Vite | Offline-first PWA client | **Vercel Hobby** (optional static host): 100 GB/month fast data transfer (hard cap, pauses instead of billing), 10 GB fast origin transfer, 1M CDN requests/month, 100 deployments/hour, 1 concurrent build, non-commercial use only. | `vite dev` / `vite preview` served locally on `localhost`. | Vercel Pro ($20+/seat/month) required for commercial use or team seats — **not used**. |
| **Styling & UI** | Tailwind CSS (utility-first, no paid UI kits) | Accessible mobile-first UI (`>=44px` touch targets) | 100% open-source MIT license, unlimited local/build use. | Bundled into static assets at build time; zero runtime dependency. | Paid component libraries — **not used**. |
| **Offline Storage** | Browser IndexedDB (via lightweight `idb` wrapper) | Local patient cache, consent, append-only observations, mutation outbox | Browser origin storage quota (typically dynamic percentage of free disk; varies by browser/OS). Zero server cost. | Built into all modern desktop/mobile browsers; works completely offline. | Proprietary sync SDKs (Firebase/Realm paid tiers) — **not used**. |
| **Offline Caching** | Service Worker (Workbox / Vite PWA or custom SW) | App-shell precaching and offline launch | Built into browser; zero cost. | Works locally over `http://localhost` (secure context) and HTTPS. | Commercial push notification relays — **not used**. |
| **Backend API** | Node.js + Express + TypeScript | REST API, RBAC, sync engine, deterministic AI adapter | **Render Free Web Service** (optional): 750 shared instance hours/month, **spins down after 15 min idle** (~1 min cold start), ephemeral disk (wiped on restart), outbound SMTP blocked. | Local Node process (`tsx` / `node dist/server.js`) on `localhost:4000`; zero cold start. | Render Starter ($7/month) for always-on web service or persistent disks — **not used**. |
| **Database** | PostgreSQL 16 (via Prisma 7 + `@prisma/adapter-pg` + Prisma Migrate) | Relational source of truth in `server/prisma/`, UUIDs, idempotency, revisions, append-only observations | **Neon Free** (preferred free cloud DB): 1 GB storage/project, 100 CU-hours/month, scales to zero after 5 min inactivity, 5 GB egress, hard cap (no unexpected charges). **Supabase Free**: 500 MB DB, pauses after 7 days inactivity. **Render Free Postgres**: 1 GB storage, **expires/deletes after 30 days** (unsuitable for persistent demos). | **Native Homebrew PostgreSQL 16** on `localhost:5432` (`ruralcare_dev`) — unlimited local storage, zero expiry, works offline in dev. | Managed HA databases, Neon/Supabase Pro ($19–$25+/month), Render paid DB ($6+/month) — **not used**. |
| **AI Adapter** | Deterministic TypeScript Rule Engine (local) | Structures intake text, flags missing fields & warning keywords (`Draft`) | 100% local CPU execution; zero token cost, zero rate limits, works offline from external APIs. | Runs directly inside Express process; optional client mirror for offline preview if needed. | OpenAI / Gemini / Anthropic paid APIs — **explicitly excluded**. |
| **Voice / Speech (P2)** | Browser `SpeechRecognition` / `speechSynthesis` + Mock fallback | Optional voice guidance / transcript helper | Zero cost, browser-dependent. Native Web Speech API often fails offline unless browser/OS on-device language pack is pre-installed (`processLocally`). | Manual text & symptom-card UI always works offline; deterministic mock voice prompt for demo. | Paid STT/TTS APIs (Whisper API, Google Cloud Speech, ElevenLabs) — **not used**. |
| **Notifications & Auth OTP** | In-app reminders & password + session auth | Follow-up reminders, RBAC sessions | Zero cost inside PostgreSQL + React UI. | Self-contained in app database. | SMS gateways (Twilio/MSG91), paid email relays, OTP providers — **not used**. |
| **Video / Audio Consult** | Simulated Media Workspace (UI + text/async thread) | Demonstrates mode selection & simulated consult | Zero cost; text/async uses Express + PostgreSQL. | Self-contained in React + Express. | Paid WebRTC TURN relays, Agora, Twilio Video, Daily.co — **not used**. |
| **Testing & CI** | Vitest, React Testing Library, Supertest, Playwright, GitHub Actions | Unit, API, offline/conflict, and E2E browser tests | **GitHub Actions Free**: unlimited minutes for **public** repos; for **private** repos, $12/month compute credit (~2,000 standard 2-core Linux minutes) + 500 MB artifact storage. | Run all test suites locally via `npm test` and Docker Postgres. | Paid CI runners or cloud device farms — **not used**. |

---

## 4. Recommended Deployment Topology for Zero-Cost Demo

1. **Primary Development & Evaluation Mode (Recommended):**
   - Everything runs locally via native Homebrew PostgreSQL (`ruralcare_dev`) + local `server/` Express API + `client/` Vite React PWA (started together via root `npm run dev`).
   - Zero cold starts, zero internet dependency during evaluation, zero 30-day database expiration, and reproducible offline throttling via Chrome DevTools / Playwright.
2. **Optional Public Free-Tier Preview Mode:**
   - Static PWA frontend on **Vercel Hobby** (non-commercial) + Express API on **Render Free** + PostgreSQL on **Neon Free** (avoiding Render Free PostgreSQL due to its 30-day hard deletion limit).
   - Must account for ~1-minute cold starts on Render Free + Neon scale-to-zero wake-up; the offline-first IndexedDB outbox naturally tolerates transient cold-start timeouts with retry backoff.
