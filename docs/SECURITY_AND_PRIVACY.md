# RuralCare Bridge — Security & Privacy Design

## 1. Scope & Disclaimers

- **Prototype Data Policy:** Only **fictional** patients, health workers, doctors, and clinical records are permitted (`AGENTS.md`). Never enter real patient names, phone numbers, Aadhaar/ABHA IDs, or medical histories.
- **Regulatory Reference Only (`RESEARCH_NOTES.md` §5, §6, §7):**
  - **Telemedicine Practice Guidelines (25 March 2020) [VERIFY]:** Used as a design reference (informed consent, identification of patient and doctor, doctor controls consultation mode, no AI prescribing/counseling, doctor details on prescription). **Not** a compliance claim.
  - **Digital Personal Data Protection (DPDP) Rules 2025 [VERIFY]:** Used as a privacy-by-design reference (plain-language notice, purpose limitation, explicit consent). Commencement dates and obligations must be verified with qualified legal counsel before any real-world deployment.

---

## 2. Authentication & Session Security (`RESEARCH_NOTES.md` §1.5)

- **Password Hashing:** Server hashes all passwords using `argon2id` (preferred) or `bcryptjs` (cost factor `>= 12`); plaintext passwords are never logged or stored.
- **Session Management & Expiry:**
  - Server issues signed HTTP-only, `SameSite=Lax` (or `Strict` for same-origin), `Secure` (in production HTTPS) cookies containing a short-lived JWT or opaque session token (e.g., 8-hour work shift expiry for workers/doctors, configurable via env var).
  - Explicit `/api/auth/logout` clears session cookies and wipes sensitive patient/clinical stores from IndexedDB (preserving only un-synced items only if explicitly warned, or requiring sync/confirmation before clearing).
- **Login Attempt Limits:** `express-rate-limit` on `/api/auth/login` plus per-account `failed_login_attempts` counter and temporary lockout (`locked_until`) in PostgreSQL.
- **Out-of-Scope Auth Features:**
  - **SMS OTP:** Excluded under the zero-cost rule (`RESEARCH_NOTES.md` §1.5).
  - **Doctor MFA:** Explicitly future scope, not part of the prototype (`RESEARCH_NOTES.md` §7).

---

## 3. Server-Enforced Authorization (RBAC)

Per `AGENTS.md`: **Enforce roles on the server, never from frontend state.**

| Resource / Action | `patient` | `health_worker` | `doctor` (pending) | `doctor` (verified) | `admin` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Register/sync patient & consent | Self view only | Create / Update (own/facility) | No | Read assigned/queue | Audit only |
| Append `clinical_observations` | No (P0) | Yes (offline & sync) | No | Yes (clarification) | No |
| View consultation queue | Own cases only | Created/facility cases | Read-only demo banner | Full queue | Metadata/counts |
| Select consultation mode | No | No | No | **Yes** | No |
| View `ai_drafts` | **No** | No (raw intake only) | Read-only | **Yes (labelled Draft)** | No |
| Finalize `doctor_notes`, referrals, follow-ups | No | No | **Blocked (`403`)** | **Yes** | No |
| Update referral/follow-up completion status | View own | Mark local follow-up/ack | No | Yes | No |
| Resolve `revision_mismatch` / review `observation_disagreement` | No | Revision mismatch (non-clinical) | No | **Yes (clinical disagreements)** | Revision mismatch |
| Verify fictional doctors & view `audit_logs` | No | No | No | No | **Yes** |

---

## 4. Fictional Doctor Verification Workflow (`RESEARCH_NOTES.md` §1.7, §6)

- Doctors register with fictional `full_name`, `qualification`, `registration_number`, and `registration_council`.
- Accounts start with `verification_status = 'pending'` and `is_demo_credential = TRUE`.
- An `admin` reviews the details and approves/rejects via `/api/admin/doctors/:id/verify` (or `/api/admin/workers/:id/verify` for health workers), suspends/reactivates via `/api/admin/users/:id/status` (checked on login and every `requireAuth` session check), registers demo facilities, views aggregated monitoring counts, and queries non-medical `audit_logs` (IDs, actors, actions, timestamps only), writing audit entries without medical text.
- Admins are server-enforced (`403`) against creating or editing clinical notes, prescriptions, observations, or referral decisions.
- UI and docs explicitly warn that this is a **fictional demo workflow** (`Demo verification, not an official credential check`) and performs no lookup against the National Medical Register or state medical councils.

---

## 5. Privacy-First Consent & Offline Storage Risks

- **Transparent Consent Notice (`RESEARCH_NOTES.md` §4):** Shown in plain language before capturing symptoms/vitals, stating what fictional demo data is stored, that offline data remains in the browser's IndexedDB on the shared device until cleared, and that AI outputs are drafts only.
- **Shared-Device Mitigation:** Because rural health workers or families may share a smartphone or tablet, logout offers a clear **"Clear Cached Patient Data on This Device"** flow (warning if un-synced outbox items remain).
- **HTTP & Input Hardening:**
  - `helmet` security headers, strict CORS origin allowlist from env config, JSON body size limits, Zod schema validation on every endpoint, and parameterized SQL (`pg` `$1, $2` placeholders — zero string interpolation).
  - Secrets (`JWT_SECRET`, `DATABASE_URL`) reside strictly in server `.env` (gitignored); `.env.example` provides safe placeholder templates only (`AGENTS.md`).
