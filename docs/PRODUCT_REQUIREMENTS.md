# RuralCare Bridge — Product Requirements

## 1. Research-Grounded Personas

All personas below are synthesized from `decisions.md` §2 and `RESEARCH_NOTES.md`; no primary user interviews were conducted.

| Persona / Role | Context & Setting | Core Needs | Primary Frustrations | Grounding Source |
| :--- | :--- | :--- | :--- | :--- |
| **Patient** (`patient`) | Fictional rural adult (18+ assumed) in Nabha, Punjab; basic smartphone familiarity and unreliable connectivity. | Plain-language interface, transparent privacy consent, ability to view consultation status, advice/prescriptions, and follow-ups; assisted submission via health worker. | Distance from qualified doctors, uncertainty using digital tools, privacy and technology anxiety. | `decisions.md` §2; `RESEARCH_NOTES.md` §2, §4 (`s44155-025-00250-0.pdf`) |
| **Health Worker** (`health_worker`) | ASHA, CHO, or nurse at a local Nabha facility operating under patchy internet. | Fast offline-first registration, consent, symptom and vitals capture; clear referral and follow-up status; safe handling of multi-device records. | Loading screens blocking care, unclear referral/follow-up loops, limited technical training. | `decisions.md` §2; `RESEARCH_NOTES.md` §2 (`Report 3.txt` **[VERIFY]**), §5 (Digisahayam **[VERIFY]**) |
| **Doctor** (`doctor`) | Remote Registered Medical Practitioner handling high consultation volume. | Complete structured history and vitals before sessions, full control over consultation mode, clear separation of unverified AI drafts from clinical records, conflict visibility. | Incomplete remote intake information, unverified AI advice, rigid connectivity assumptions. | `decisions.md` §2; `RESEARCH_NOTES.md` §1, §5 (Telemedicine Practice Guidelines **[VERIFY]**) |
| **Admin** (`admin`) | Platform coordinator managing demo accounts and system governance. | Demo doctor credential review workflow, user/role management, visibility into audit logs and unresolved sync conflicts. | Unverified accounts accessing clinical queues, lack of activity traceability. | `RESEARCH_NOTES.md` §1.7, §3 (`reprt 2.txt`) |

---

## 2. Prioritized Requirements (P0 / P1 / P2)

- **P0 (Must-Have Prototype Scope):** Golden path (`decisions.md` §3), offline capture & sync, two-device conflict/disagreement preservation, deterministic AI `Draft`, doctor-controlled consultation mode, visibly labelled simulated session, closed-loop referral & follow-up, server-enforced RBAC, and demo doctor verification.
- **P1 (Should-Have Enhancement Scope):** Bilingual Hindi/English UI toggle, printable/portable patient visit summary, expanded consultation queue filtering, and network-condition benchmarking harness.
- **P2 (Future / Experimental Scope):** Browser-feature-detected voice input/guidance (mock or Web Speech API fallback where supported, `RESEARCH_NOTES.md` §7), Punjabi translation, MFA for doctors (`RESEARCH_NOTES.md` §7), specialist doctor-to-doctor consults (`RESEARCH_NOTES.md` §1.2), ABDM & device integrations (`RESEARCH_NOTES.md` §3).

### 2.1 Authentication, Access Control & Governance

| ID | Priority | Role(s) | Requirement | Acceptance Criteria |
| :--- | :--- | :--- | :--- | :--- |
| REQ-AUTH-01 | **P0** | All | Server-validated authentication with password hashing, session expiry, and login rate limiting (`RESEARCH_NOTES.md` §1.5). | Passwords hashed with `argon2` or `bcrypt`; expired tokens rejected; repeated failed logins throttled; zero secrets in frontend bundle. |
| REQ-AUTH-02 | **P0** | All | Server-enforced Role-Based Access Control (RBAC) across `patient`, `health_worker`, `doctor`, `admin` (`AGENTS.md`). | Every API route validates session + role on server; frontend role toggles cannot elevate privileges. |
| REQ-AUTH-03 | **P0** | Admin | Fictional demo doctor verification workflow (`RESEARCH_NOTES.md` §1.7, §3, §6). | Admin reviews fictional doctor profile (full name, qualification, registration number) and sets `verified`/`rejected`. Unverified doctors cannot finalize consultations. UI displays explicit disclaimer that verification is fictional/demo only. |
| REQ-AUTH-04 | **P2** | Doctor | Multi-factor authentication (MFA) for healthcare professionals (`RESEARCH_NOTES.md` §7). | Explicitly deferred out of prototype scope; SMS OTP excluded under zero-cost rule (`RESEARCH_NOTES.md` §1.5). |

### 2.2 Offline-First Intake, Consent & Sync

| ID | Priority | Role(s) | Requirement | Acceptance Criteria |
| :--- | :--- | :--- | :--- | :--- |
| REQ-OFF-01 | **P0** | Health Worker | Offline-first patient registration (fictional demographics, preferred language, facility tag). | Saves immediately to IndexedDB with client-generated UUIDv4 and `revision = 1` when `navigator.onLine === false`. |
| REQ-OFF-02 | **P0** | Health Worker, Patient | Transparent privacy & telehealth consent capture (`RESEARCH_NOTES.md` §4, §5 Telemedicine Guidelines & DPDP Rules 2025 **[VERIFY]**). | Plain-language notice states purpose, prototype/fictional status, and AI Draft limitation; explicit consent timestamp and version saved offline before consultation submission. |
| REQ-OFF-03 | **P0** | Health Worker | Structured symptom cards and vital signs entry (`RESEARCH_NOTES.md` §2 **[VERIFY]**, §4). | Large touch targets (`>= 44x44px`), plain-language symptom checklist + free-text note, vitals (BP systolic/diastolic, temperature, SpO2, heart rate, respiratory rate, blood glucose) stored as append-only observations. |
| REQ-OFF-04 | **P0** | Health Worker | Immediate emergency warning banner for critical danger signs (`RESEARCH_NOTES.md` §3). | Deterministic client-side check displays non-diagnostic banner directing patient/worker to seek immediate in-person emergency care when danger thresholds/keywords appear, without blocking offline save. |
| REQ-OFF-05 | **P0** | Health Worker | IndexedDB sync outbox with idempotency keys and PWA service worker app-shell caching. | App reloads offline; queued mutations display pending count, retry with exponential backoff on reconnect, and never create duplicate server rows on retry. |
| REQ-OFF-06 | **P0** | Health Worker, Doctor | Two-device conflict & observation disagreement preservation (`AGENTS.md`; `RESEARCH_NOTES.md` §1.8). | Two offline vitals for the same patient/request from different devices are both saved as append-only rows and flagged for review; competing edits to the same mutable record revision create a preserved conflict entry (`sync_conflicts`) without silent overwrite. |
| REQ-OFF-07 | **P1** | Health Worker | Sync batching & optional GZIP payload compression benchmark (`RESEARCH_NOTES.md` §2). | Sync endpoint supports configurable batching and standard HTTP gzip; benchmarked under simulated slow network before reporting metrics. |

### 2.3 Deterministic AI Assistant (Doctor Support Only)

| ID | Priority | Role(s) | Requirement | Acceptance Criteria |
| :--- | :--- | :--- | :--- | :--- |
| REQ-AI-01 | **P0** | Doctor (System) | Deterministic mock AI adapter generating structured intake summary (`RESEARCH_NOTES.md` §3, §7). | Runs locally on server with zero external AI API calls; produces structured summary, missing-field prompts, and rule-based warning highlights from intake data. |
| REQ-AI-02 | **P0** | Doctor | Mandatory **`Draft`** labelling and separate storage (`AGENTS.md`). | Stored in `ai_drafts` table; never merged into `doctor_notes`; UI renders clear `Draft — Not Clinical Advice / Doctor Review Required` badge. |
| REQ-AI-03 | **P0** | All | Strict prohibition of AI diagnosis, prescribing, dosage, or triage (`AGENTS.md`; `RESEARCH_NOTES.md` §1.4). | Output schema contains no diagnosis codes, drug/dosage suggestions, or urgency/wait-time verdicts; automated tests verify prohibited patterns are absent. |

### 2.4 Doctor Queue, Consultation Modes & Closed-Loop Care

| ID | Priority | Role(s) | Requirement | Acceptance Criteria |
| :--- | :--- | :--- | :--- | :--- |
| REQ-DOC-01 | **P0** | Doctor | Consultation request queue showing patient context, vitals, sync/conflict flags, and network hints. | Verified doctor sees pending/in-review requests ordered chronologically with clear visual badge if observation disagreements or edit conflicts exist. |
| REQ-DOC-02 | **P0** | Doctor | Doctor-controlled consultation mode selection (`RESEARCH_NOTES.md` §1.1, `decisions.md` §3). | System shows connectivity indicator and suggested modes (`video`, `audio`, `text`, `asynchronous`), while the doctor explicitly selects and records the chosen mode; weak network never locks out a mode the doctor deems necessary. |
| REQ-DOC-03 | **P0** | Doctor, Health Worker, Patient | Simulated consultation session (`AGENTS.md`; `decisions.md` §3). | Video/audio/text/async workspace displays a persistent, unmistakable **`SIMULATED SESSION — PROTOTYPE ONLY`** banner; text/async message thread works over standard API without paid media servers. |
| REQ-DOC-04 | **P0** | Doctor | Doctor-approved clinical notes and prescription/advice record (`AGENTS.md`). | Only a server-verified doctor can submit `doctor_notes` and mark a consultation `completed`; doctor details (fictional name, qualification, registration number) are displayed on the summary (`RESEARCH_NOTES.md` §5 **[VERIFY]**). |
| REQ-DOC-05 | **P0** | Doctor, Health Worker, Patient | Closed-loop structured referral and follow-up scheduling (`RESEARCH_NOTES.md` §2 **[VERIFY]**, §3). | Referral uses structured fields (target facility type, reason category, clinical summary, urgency note — preventing one-word notes) with status (`pending`, `acknowledged`, `completed`, `missed`). Follow-ups track scheduled date and completion/missed status. |
| REQ-DOC-06 | **P0** | Patient, Health Worker | Patient and worker status visibility & in-app follow-up reminders (`decisions.md` §3; `RESEARCH_NOTES.md` §7). | Patient and worker views show consultation status, doctor-approved advice/prescription, referral tracker, and in-app reminder banners for upcoming or missed follow-ups (no SMS/push billing). |
| REQ-DOC-07 | **P1** | Patient, Health Worker | Printable / offline-readable portable visit & referral summary (`RESEARCH_NOTES.md` §2). | Browser print stylesheet (`window.print()`) produces a clean, offline-accessible summary displaying doctor-approved notes, referral status, and `Draft` exclusion. |

### 2.5 Accessibility, Localization & Future Features

| ID | Priority | Role(s) | Requirement | Acceptance Criteria |
| :--- | :--- | :--- | :--- | :--- |
| REQ-UX-01 | **P0** | Patient, Health Worker | Low-literacy, touch-friendly UI (`RESEARCH_NOTES.md` §2 **[VERIFY]**, §4). | Minimum `44x44px` tap targets, high-contrast typography, short plain-language labels, and clear offline/sync badges. |
| REQ-UX-02 | **P1** | Patient, Health Worker | English and Hindi UI translation toggle (`RESEARCH_NOTES.md` §3). | Static i18n dictionary covers core navigation, consent text, symptom cards, and status labels without external translation APIs. |
| REQ-UX-03 | **P2** | Patient, Health Worker | Experimental voice-guided intake and browser SpeechRecognition (`RESEARCH_NOTES.md` §7). | Feature-detected (`SpeechRecognition` / `speechSynthesis`) or deterministic mock voice prompt only; clearly labelled experimental/optional with full manual text fallback when offline or unsupported. |
| REQ-UX-04 | **P2** | Doctor, Admin | Specialist doctor-to-doctor consults, ABDM hooks, and medical-device integrations (`RESEARCH_NOTES.md` §1.2, §3). | Out of scope for prototype; documented as future extensibility boundaries only. |
