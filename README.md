# RuralCare Bridge

Offline-first telehealth web prototype designed for low-connectivity rural settings (target community: Nabha, Punjab).

> **Important Notices**
> - **Fictional data only:** All patients, clinicians, facilities, and clinical records in this repository are fictional. Never enter real patient information.
> - **Not clinically validated:** This prototype is not clinically validated, approved, or certified as compliant with medical device, telemedicine, or data-protection regulations.
> - **AI & simulated media boundaries:** Any AI output is a `Draft` assistant summary for doctor review only (no diagnosis, prescribing, dosage, or triage). Video and audio sessions are simulated and visibly labelled as such.

## Repository Structure

- `client/` — React 19 + TypeScript + Vite + Tailwind CSS frontend
- `server/` — Express + TypeScript + Prisma + PostgreSQL API server
- `docs/` — Architecture, requirements, sync design, safety, and roadmap specifications

## Local Setup (Phase 1)

1. Ensure PostgreSQL 16 is running locally with database `ruralcare_dev`.
2. Copy environment templates:
   - `cp client/.env.example client/.env`
   - `cp server/.env.example server/.env` (set `DATABASE_URL` to your local `ruralcare_dev` instance)
3. Install dependencies from the repository root:
   ```bash
   npm install
   ```
4. Run database migrations and seed fictional demo accounts:
   ```bash
   npm --workspace server run prisma:migrate
   npm --workspace server run prisma:seed
   ```
   > **Demo-only seed credentials (fictional accounts, never for production; seed refuses `NODE_ENV=production`):**
   > - Admin: `demo.admin` / `demo-admin-pass-001`
   > - Worker: `demo.worker.1` / `demo-worker-pass-001`
   > - Approved Doctor: `demo.doctor.approved` / `demo-doctor-pass-001` *(demo verification, not an official credential check)*
   > - Pending Doctor: `demo.doctor.pending` / `demo-doctor-pass-001`
   > - Patient: `demo.patient.1` / `demo-patient-pass-001`
5. Start both `client` and `server` in development mode:
   ```bash
   npm run dev
   ```

## Scripts

- `npm run dev` — Start both Vite client (`http://localhost:5173`) and Express API (`http://localhost:4000`)
- `npm run build` — Build `server` and `client`
- `npm run lint` — Run ESLint on `client` and `server`
- `npm test` — Run test suites on `client` and `server`

## Phase 5 Doctor Module Notes

- Approved/demo-verified doctors access `/api/doctor/*` and `/doctor` for queue review, accept/reject actions, patient history/observations/simulated attachment inspection, informational network hints with doctor-chosen modes (`video`, `audio`, `text`, `asynchronous`), visibly labelled `SIMULATED` session controls/messages (no live video/audio), separate `doctor_notes`, `DEMO` prescriptions (with zero app dosage suggestions), and availability settings (`available`, `busy`, `offline`).

## Phase 6 Referral, Follow-Up & In-App Notifications Notes

- `/api/referrals` enforces an 8-state referral lifecycle (`created`, `awaiting_acceptance`, `accepted`, `appointment_scheduled`, `patient_attended`, `feedback_pending`, `feedback_received`, `closed`), role-gated transitions, and writes every change to `referral_status_history`.
- `/api/follow-ups` supports scheduling, completion, and listing where overdue `scheduled` follow-ups are computed as `missed` at read time rather than stored.
- `/api/notifications` provides in-app read/unread notifications polled every 30 seconds (no SMS, WhatsApp, or email), and `/api/worker/operations` aggregates facility pending consultations, missed follow-ups, and referrals awaiting feedback.

## Phase 7 Thin Admin Module Notes

- `/api/admin/*` and `/admin` provide admin-only doctor/worker approval (`Demo verification, not an official credential check`), account suspend/reactivate (`isActive` checked on login and every authenticated request), facility registration, user directory, monitoring counts (including runtime-computed missed follow-ups), and filtered non-medical `audit_logs` (IDs and actions only). Admins are blocked (`403`) from creating or editing clinical notes, prescriptions, observations, or referral decisions.

## Phase 8 AI Assistance & Language Polish Notes

- `server/src/ai/` defines an `AiProvider` interface implemented by `DeterministicMockAiProvider` (zero external network calls, keys, or banned diagnostic/dosage/triage/safe-to-wait phrasing).
- Approved doctors can generate, inspect beside source observations, approve (creating a new `doctor_notes` row with `source_ai_draft_id` provenance while keeping `ai_drafts` intact), or reject `Draft` + `Simulated` summaries via `/api/doctor/consultations/:id/ai-draft*`.
- Optional browser voice input is feature-detected, off by default, and gated behind explicit user consent with an external-audio privacy notice; English/Hindi strings live in manual dictionaries (`client/src/i18n/en.json` and `hi.json`, keeping `NEEDS_NATIVE_SPEAKER_REVIEW`).
