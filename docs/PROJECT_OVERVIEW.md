# RuralCare Bridge — Project Overview

## 1. Purpose and Problem Statement

RuralCare Bridge is a zero-cost, offline-first telehealth web prototype designed to connect rural patients and frontline community health workers with remote qualified doctors in low-connectivity environments.

Research notes on rural telehealth deployments identify recurring barriers that motivate this architecture:
- **Unreliable internet connectivity** at rural facilities blocks live video consultations and stalls web applications that require continuous connectivity (`RESEARCH_NOTES.md` §1 `Cons of the Existing Solution - Med.txt`; `RESEARCH_NOTES.md` §2 `Report 3.txt` **[VERIFY]**).
- **Incomplete remote clinical context** frustrates remote doctors when frontline intake lacks structured history, vitals, or clear referral notes (`decisions.md` §2; `RESEARCH_NOTES.md` §2 `Report 3.txt` **[VERIFY]**).
- **Digital literacy and technology anxiety** make self-service smartphone workflows difficult for many rural adults, increasing the need for health-worker-assisted intake, large touch targets, plain language, and transparent privacy notices (`RESEARCH_NOTES.md` §1 `Cons of the Existing Solution - Med.txt`; `RESEARCH_NOTES.md` §4 `s44155-025-00250-0.pdf` Moray 2025).
- **Broken referral and follow-up loops** cause missed appointments and stalled care when referral notes are unstructured or status is not visible back to the local facility (`RESEARCH_NOTES.md` §2 `Report 3.txt` **[VERIFY]**).
- **Offline multi-device data conflicts** risk silently overwriting clinical observations when two health workers record measurements offline on different devices (`RESEARCH_NOTES.md` §1 `Cons of the Existing Solution - Med.txt`).

## 2. Target Community and Evidence Scope

- **Chosen target community:** **Nabha, Punjab** (`decisions.md` §1). Nabha is selected because the MediLink analysis (`RESEARCH_NOTES.md` §1 `Cons of the Existing Solution - Med.txt`) documents unreliable connectivity and the need for offline-capable, multi-mode telemedicine in that setting.
- **Comparative evidence only:** Insights from Bihar (`Report 3.txt` Common Review Mission notes **[VERIFY]**), the Digisahayam assisted telemedicine study (Jose et al., BMC Primary Care, October 2024 **[VERIFY]**), and the Pune-area Technology Acceptance Model survey (`s44155-025-00250-0.pdf`, Moray 2025) inform general design choices such as assisted intake and closed-loop referrals, **not** claims about Nabha's specific infrastructure or demographics (`decisions.md` §1).
- **Prototype boundaries:** RuralCare Bridge is a software engineering prototype using **fictional data only**. No user interviews or field trials have been conducted (`decisions.md` §2; `RESEARCH_NOTES.md` §6).

## 3. Core Design Principles

1. **Offline-First by Default:** Frontline intake (registration, consent, symptoms, vitals) writes immediately to local browser storage (IndexedDB) using client-generated UUIDs and idempotency keys, synchronizing later without blocking the user (`RESEARCH_NOTES.md` §2; `decisions.md` §3).
2. **Never Silently Overwrite Clinical Data:** Independently measured observations (such as two blood pressure readings from separate devices) are stored as append-only records; both are preserved and flagged for clinician review. True concurrent edits to the same mutable record revision are preserved in a conflict log (`AGENTS.md`; `RESEARCH_NOTES.md` §1.8).
3. **AI Assists Doctors Only:** AI never diagnoses, prescribes, calculates dosages, or performs triage. A deterministic mock adapter structures intake text, highlights missing fields, and flags warning keywords under a mandatory **`Draft`** label stored separately from doctor-approved notes (`AGENTS.md`; `RESEARCH_NOTES.md` §1.4, §7).
4. **Doctor-Controlled Consultation Mode:** Network indicators may suggest modes (`video`, `audio`, `text`, `asynchronous`), but only the remote doctor chooses the clinically appropriate mode (`RESEARCH_NOTES.md` §1.1, §5 Telemedicine Practice Guidelines **[VERIFY]**; `decisions.md` §3).
5. **Simulated Media & Zero Cost:** Video and audio consultation interfaces are simulated in-browser with no paid streaming, SMS, hosting, or commercial AI APIs, and must always be visibly labelled as **`SIMULATED`** (`AGENTS.md`).
6. **Server-Enforced Authorization:** Role permissions (`patient`, `health_worker`, `doctor`, `admin`) and fictional doctor verification status are enforced strictly on the Express API server, never trusted from client state (`AGENTS.md`).

## 4. Non-Claims and Guardrails

Per `RESEARCH_NOTES.md` §6 and §7, this project **never** claims that:
- The prototype is clinically validated, regulatory-approved, or legally compliant with the Telemedicine Practice Guidelines (25 March 2020 **[VERIFY]**) or Digital Personal Data Protection (DPDP) Rules 2025 (**[VERIFY]**).
- The software solves doctor shortages, physical clinic deficits, or telecommunications infrastructure gaps.
- Unmeasured engineering hypotheses (e.g., GZIP compression ratios, batch sync throughput) are achieved before empirical benchmarking.
- Demo doctor verification checks real government medical registers, or that simulated video/audio sessions represent live clinical calls.

## 5. Document Map

- [PRODUCT_REQUIREMENTS.md](file:///Users/shubham/Projects/ruralcare-bridge/docs/PRODUCT_REQUIREMENTS.md) — User roles, personas, and P0/P1/P2 requirements
- [USER_WORKFLOWS.md](file:///Users/shubham/Projects/ruralcare-bridge/docs/USER_WORKFLOWS.md) — End-to-end golden path and two-device conflict scenario
- [SYSTEM_ARCHITECTURE.md](file:///Users/shubham/Projects/ruralcare-bridge/docs/SYSTEM_ARCHITECTURE.md) — Full-stack component architecture (React PWA, Express, PostgreSQL, IndexedDB, Service Worker)
- [TECH_STACK_AND_FREE_TIER.md](file:///Users/shubham/Projects/ruralcare-bridge/docs/TECH_STACK_AND_FREE_TIER.md) — Tooling, real free-tier limits, local fallbacks, and billing boundaries
- [DATABASE_DESIGN.md](file:///Users/shubham/Projects/ruralcare-bridge/docs/DATABASE_DESIGN.md) — PostgreSQL schema with offline UUIDs, idempotency, revisions, and append-only observations
- [OFFLINE_SYNC_DESIGN.md](file:///Users/shubham/Projects/ruralcare-bridge/docs/OFFLINE_SYNC_DESIGN.md) — IndexedDB outbox, sync protocol, disagreement detection, and conflict resolution
- [AI_SAFETY.md](file:///Users/shubham/Projects/ruralcare-bridge/docs/AI_SAFETY.md) — Deterministic AI adapter boundaries, Draft separation, and emergency warnings
- [SECURITY_AND_PRIVACY.md](file:///Users/shubham/Projects/ruralcare-bridge/docs/SECURITY_AND_PRIVACY.md) — Authentication, RBAC, consent notice, DPDP 2025 **[VERIFY]** notes, and secret hygiene
- [CODING_STANDARDS.md](file:///Users/shubham/Projects/ruralcare-bridge/docs/CODING_STANDARDS.md) — TypeScript, React, Express, SQL, and documentation conventions
- [RISKS_AND_DEPENDENCIES.md](file:///Users/shubham/Projects/ruralcare-bridge/docs/RISKS_AND_DEPENDENCIES.md) — Technical, clinical-safety, free-tier, and research-verification risks
- [DEVELOPMENT_ROADMAP.md](file:///Users/shubham/Projects/ruralcare-bridge/docs/DEVELOPMENT_ROADMAP.md) — Phased implementation plan (Phases 0–12)
- [TESTING_STRATEGY.md](file:///Users/shubham/Projects/ruralcare-bridge/docs/TESTING_STRATEGY.md) — Unit, integration, offline/conflict, and usability test strategy
- [KNOWN_LIMITATIONS.md](file:///Users/shubham/Projects/ruralcare-bridge/docs/KNOWN_LIMITATIONS.md) — Explicit prototype gaps, unverified items, and deferred scope
