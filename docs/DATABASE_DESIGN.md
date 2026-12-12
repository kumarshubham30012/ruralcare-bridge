# RuralCare Bridge — Database Design

## 1. Design Principles (Offline-First from Day One)

Per Phase 0 architectural requirements and `AGENTS.md`:
1. **Client-Generated UUIDs (`UUID` primary keys):** Every record created offline (`patients`, `consent_records`, `consultation_requests`, `clinical_observations`, `consultation_messages`) uses a client-generated UUIDv4 as its primary key (`DEFAULT gen_random_uuid()` only as server fallback). Offline devices never depend on server auto-increment sequences to link child records.
2. **Idempotency Keys (`sync_events`):** Every mutation sent from an offline outbox carries a unique `idempotency_key` (`UUID`, `UNIQUE`). Replayed requests return the original outcome without creating duplicate records.
3. **Revision Numbers on Mutable Entities:** Mutable tables (`patients`, `consultation_requests`, `doctor_notes`, `referrals`, `follow_ups`, `users`) store `revision INTEGER NOT NULL DEFAULT 1` and `has_unresolved_conflict BOOLEAN NOT NULL DEFAULT FALSE`. Updates require `expected_revision`; mismatches are preserved in `sync_conflicts` rather than overwriting.
4. **Append-Only Clinical Observations (`clinical_observations`):** Vitals and symptom observations are **immutable**. Corrections or second readings from another device append new rows rather than updating or deleting prior rows (`AGENTS.md`; `RESEARCH_NOTES.md` §1.8).
5. **Strict AI Draft vs. Doctor Note Separation:** `ai_drafts` and `doctor_notes` are physically separate tables with distinct permissions (`AGENTS.md`).
6. **Fictional Data Only:** Seed and test data represent fictional Nabha residents and fictional clinicians (`AGENTS.md`).
7. **Prisma Layout (Phase 1+):** PostgreSQL (`ruralcare_dev`) schema and SQL migrations are managed in `server/prisma/schema.prisma` and `server/prisma/migrations/` via `server/prisma.config.ts`, accessed from `server/src/db/` through `PrismaClient` with `@prisma/adapter-pg`.

---

## 2. Entity-Relationship Overview

```mermaid
erDiagram
  facilities ||--o{ users : "assigns"
  users ||--o| doctor_profiles : "has (if doctor)"
  users ||--o{ patients : "registers"
  patients ||--o{ consent_records : "grants"
  patients ||--o{ consultation_requests : "has"
  consultation_requests ||--o{ clinical_observations : "includes (append-only)"
  consultation_requests ||--o| ai_drafts : "summarized by (Draft)"
  consultation_requests ||--o{ consultation_messages : "has thread"
  consultation_requests ||--o| doctor_notes : "finalized by"
  consultation_requests ||--o{ referrals : "triggers"
  consultation_requests ||--o{ follow_ups : "schedules"
  users ||--o{ sync_events : "submits"
  users ||--o{ audit_logs : "performs"
```

---

## 3. Core Tables & Columns

### 3.1 `facilities`, `users` & `doctor_profiles`
- **`facilities`**:
  - `id` (`UUID`, PK)
  - `name` (`TEXT`, NOT NULL — e.g., fictional Demo Sub-Centre Alpha)
  - `facility_type` (`TEXT`, NOT NULL)
  - `locality` (`TEXT`, NOT NULL)
  - `is_demo` (`BOOLEAN`, NOT NULL DEFAULT `TRUE`)
  - `created_at` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)
  - `updated_at` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)

- **`users`**:
  - `id` (`UUID`, PK)
  - `username` (`TEXT`, UNIQUE, NOT NULL)
  - `password_hash` (`TEXT`, NOT NULL)
  - `role` (`TEXT`, NOT NULL, `CHECK (role IN ('patient','health_worker','doctor','admin'))`)
  - `approval_status` (`TEXT`, NOT NULL DEFAULT `'pending'`)
  - `display_name` (`TEXT`, NOT NULL)
  - `facility_id` (`UUID`, nullable, FK -> `facilities.id`)
  - `preferred_language` (`TEXT`, NOT NULL DEFAULT `'en'`)
  - `is_active` (`BOOLEAN`, NOT NULL DEFAULT `TRUE`)
  - `failed_login_attempts` (`INTEGER`, NOT NULL DEFAULT `0`)
  - `locked_until` (`TIMESTAMPTZ`, nullable)
  - `revision` (`INTEGER`, NOT NULL DEFAULT `1`)
  - `created_at` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)
  - `updated_at` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)

- **`doctor_profiles`** *(fictional demo verification workflow only; `RESEARCH_NOTES.md` §1.7, §6)*:
  - `user_id` (`UUID`, PK, FK -> `users.id`)
  - `full_name` (`TEXT`, NOT NULL)
  - `qualification` (`TEXT`, NOT NULL)
  - `registration_number` (`TEXT`, NOT NULL)
  - `registration_council` (`TEXT`, NOT NULL)
  - `verification_status` (`TEXT`, NOT NULL DEFAULT `'pending'`, `CHECK (verification_status IN ('pending','verified','rejected'))`)
  - `availability_status` (`TEXT`, NOT NULL DEFAULT `'available'`, `CHECK (availability_status IN ('available','busy','offline'))`)
  - `availability_updated_at` (`TIMESTAMPTZ`, nullable)
  - `is_demo_credential` (`BOOLEAN`, NOT NULL DEFAULT `TRUE`, `CHECK (is_demo_credential = TRUE)`)
  - `reviewed_by_admin_id` (`UUID`, nullable, FK -> `users.id`)
  - `reviewed_at` (`TIMESTAMPTZ`, nullable)
  - `review_notes` (`TEXT`, nullable)

### 3.2 `patients` (Mutable, Revisioned, Client-UUID)
- `id` (`UUID`, PK — client-generated)
- `linked_user_id` (`UUID`, nullable, FK -> `users.id` — allows patient self-view login)
- `patient_code` (`TEXT`, UNIQUE — human-readable fictional ID, e.g., `NBH-0001`)
- `full_name` (`TEXT`, NOT NULL)
- `age_years` (`INTEGER`, NOT NULL, `CHECK (age_years >= 0 AND age_years <= 120)`)
- `sex` (`TEXT`, NOT NULL, `CHECK (sex IN ('female','male','other','prefer_not_to_say'))`)
- `village_locality` (`TEXT`, NOT NULL)
- `phone_number` (`TEXT`, nullable)
- `preferred_language` (`TEXT`, NOT NULL DEFAULT `'en'`)
- `facility_id` (`UUID`, nullable, FK -> `facilities.id` — scopes health-worker lookup to their facility)
- `created_by` (`UUID`, NOT NULL, FK -> `users.id`)
- `device_id` (`TEXT`, NOT NULL)
- `revision` (`INTEGER`, NOT NULL DEFAULT `1`)
- `has_unresolved_conflict` (`BOOLEAN`, NOT NULL DEFAULT `FALSE`)
- `server_seq` (`BIGSERIAL`, NOT NULL)
- `created_at_client` (`TIMESTAMPTZ`, NOT NULL)
- `created_at_server` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)
- `updated_at_server` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)

### 3.3 `consent_records` (Append-Only)
- `id` (`UUID`, PK — client-generated)
- `patient_id` (`UUID`, NOT NULL, FK -> `patients.id`)
- `consent_version` (`TEXT`, NOT NULL — e.g., `'v1.0-prototype'`)
- `consent_given` (`BOOLEAN`, NOT NULL)
- `assisted_by_user_id` (`UUID`, nullable, FK -> `users.id`)
- `notice_language` (`TEXT`, NOT NULL DEFAULT `'en'`)
- `device_id` (`TEXT`, NOT NULL)
- `captured_at_client` (`TIMESTAMPTZ`, NOT NULL)
- `created_at_server` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)

### 3.4 `consultation_requests` (Mutable, Revisioned, Client-UUID)
- `id` (`UUID`, PK — client-generated)
- `patient_id` (`UUID`, NOT NULL, FK -> `patients.id`)
- `consent_id` (`UUID`, NOT NULL, FK -> `consent_records.id`)
- `created_by_user_id` (`UUID`, NOT NULL, FK -> `users.id`)
- `assigned_doctor_id` (`UUID`, nullable, FK -> `users.id`)
- `status` (`TEXT`, NOT NULL DEFAULT `'awaiting_doctor_review'`, `CHECK (status IN ('awaiting_doctor_review','in_consultation','completed','referred','cancelled'))`)
- `chief_complaint_summary` (`TEXT`, NOT NULL)
- `client_network_hint` (`TEXT`, nullable — `'offline'|'slow'|'good'`)
- `suggested_mode` (`TEXT`, nullable — `'video'|'audio'|'text'|'asynchronous'`)
- `selected_mode` (`TEXT`, nullable — **doctor-chosen** `'video'|'audio'|'text'|'asynchronous'`)
- `mode_selected_by_doctor_id` (`UUID`, nullable, FK -> `users.id`)
- `mode_selected_at` (`TIMESTAMPTZ`, nullable)
- `simulated_session_status` (`TEXT`, NOT NULL DEFAULT `'not_started'`, `CHECK (simulated_session_status IN ('not_started','simulated_connected','simulated_on_hold','simulated_ended'))`)
- `rejected_by_doctor_id` (`UUID`, nullable, FK -> `users.id`)
- `rejection_reason` (`TEXT`, nullable)
- `rejected_at` (`TIMESTAMPTZ`, nullable)
- `emergency_warning_shown` (`BOOLEAN`, NOT NULL DEFAULT `FALSE`)
- `simulated_attachments_json` (`JSONB`, NOT NULL DEFAULT `'[]'` — metadata only, no real file storage)
- `device_id` (`TEXT`, NOT NULL)
- `revision` (`INTEGER`, NOT NULL DEFAULT `1`)
- `has_unresolved_conflict` (`BOOLEAN`, NOT NULL DEFAULT `FALSE`)
- `server_seq` (`BIGSERIAL`, NOT NULL)
- `created_at_client` (`TIMESTAMPTZ`, NOT NULL)
- `created_at_server` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)
- `updated_at_server` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)

### 3.5 `clinical_observations` (Strictly Append-Only)
- `id` (`UUID`, PK — client-generated)
- `patient_id` (`UUID`, NOT NULL, FK -> `patients.id`)
- `consultation_request_id` (`UUID`, NOT NULL, FK -> `consultation_requests.id`)
- `observation_type` (`TEXT`, NOT NULL — `'blood_pressure'|'temperature_c'|'spo2_pct'|'heart_rate_bpm'|'resp_rate'|'blood_glucose_mgdl'|'symptoms'`)
- `value_json` (`JSONB`, NOT NULL — e.g., `{"systolic":120,"diastolic":80,"unit":"mmHg"}` or `{"tags":["fever","cough"],"duration_days":3,"notes":"..."}`)
- `recorded_by_user_id` (`UUID`, NOT NULL, FK -> `users.id`)
- `device_id` (`TEXT`, NOT NULL)
- `supersedes_observation_id` (`UUID`, nullable, FK -> `clinical_observations.id` — for explicit corrections without mutating history)
- `recorded_at_client` (`TIMESTAMPTZ`, NOT NULL)
- `server_seq` (`BIGSERIAL`, NOT NULL)
- `created_at_server` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)

*Database rule:* `clinical_observations` rows are insert-only. There is no `UPDATE` and no `DELETE` in application code. A correction is a new row whose `supersedes_observation_id` points at the row it replaces. Two different readings of the same type in the same encounter are two rows. Conflict and review state is never stored on an observation row. It lives in `sync_conflicts`, which holds references to both observation ids, their authors, devices and timestamps, a status (`open` or `resolved`), and the reviewer's reason. Resolving a conflict updates `sync_conflicts` only, writes an audit log entry, and leaves every observation intact. No clinical thresholds are applied.

### 3.6 `ai_drafts` (Isolated from Doctor Notes)
- `id` (`UUID`, PK)
- `consultation_request_id` (`UUID`, UNIQUE, NOT NULL, FK -> `consultation_requests.id`)
- `adapter_name` (`TEXT`, NOT NULL — e.g., `'deterministic-mock-v1'`)
- `status` (`TEXT`, NOT NULL DEFAULT `'draft'`, `CHECK (status IN ('draft','approved','rejected'))`)
- `is_draft` (`BOOLEAN`, NOT NULL DEFAULT `TRUE`, `CHECK (is_draft = TRUE)`)
- `is_simulated` (`BOOLEAN`, NOT NULL DEFAULT `TRUE`)
- `disclaimer` (`TEXT`, NOT NULL DEFAULT `'DRAFT (Simulated) — AI assistant intake summary for doctor review only. Not clinical advice.'`)
- `structured_summary` (`TEXT`, NOT NULL)
- `missing_info_json` (`JSONB`, NOT NULL DEFAULT `'[]'`)
- `warning_flags_json` (`JSONB`, NOT NULL DEFAULT `'[]'`)
- `source_observation_ids` (`UUID[]`, NOT NULL)
- `reviewed_by_doctor_id` (`UUID`, nullable, FK -> `users.id`)
- `reviewed_at` (`TIMESTAMPTZ`, nullable)
- `review_notes` (`TEXT`, nullable)
- `generated_at` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)

### 3.7 `doctor_notes` & `demo_prescriptions` (Doctor-Only Finalized Clinical Record)
- **`doctor_notes`**:
  - `id` (`UUID`, PK)
  - `consultation_request_id` (`UUID`, UNIQUE, NOT NULL, FK -> `consultation_requests.id`)
  - `doctor_id` (`UUID`, NOT NULL, FK -> `users.id`)
  - `source_ai_draft_id` (`UUID`, nullable, FK -> `ai_drafts.id` — provenance link when authored via draft approval; draft remains intact)
  - `assessment_notes` (`TEXT`, NOT NULL)
  - `advice_and_prescription` (`TEXT`, NOT NULL)
  - `is_simulated_session` (`BOOLEAN`, NOT NULL DEFAULT `TRUE`)
  - `revision` (`INTEGER`, NOT NULL DEFAULT `1`)
  - `finalized_at` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)
  - `updated_at_server` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)

- **`demo_prescriptions`** *(fictional `DEMO` prototype form only — no app dosage suggestions)*:
  - `id` (`UUID`, PK)
  - `consultation_request_id` (`UUID`, UNIQUE, NOT NULL, FK -> `consultation_requests.id`)
  - `patient_id` (`UUID`, NOT NULL, FK -> `patients.id`)
  - `doctor_id` (`UUID`, NOT NULL, FK -> `users.id`)
  - `is_demo` (`BOOLEAN`, NOT NULL DEFAULT `TRUE`)
  - `demo_label` (`TEXT`, NOT NULL)
  - `medications_json` (`JSONB`, NOT NULL DEFAULT `'[]'`)
  - `general_advice` (`TEXT`, NOT NULL DEFAULT `''`)
  - `revision` (`INTEGER`, NOT NULL DEFAULT `1`)
  - `created_at_server` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)
  - `updated_at_server` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)

### 3.8 `consultation_messages` (Simulated Async/Text Session Thread)
- `id` (`UUID`, PK — client or server UUID)
- `consultation_request_id` (`UUID`, NOT NULL, FK -> `consultation_requests.id`)
- `sender_user_id` (`UUID`, NOT NULL, FK -> `users.id`)
- `sender_role` (`TEXT`, NOT NULL)
- `message_text` (`TEXT`, NOT NULL)
- `is_simulated_context` (`BOOLEAN`, NOT NULL DEFAULT `TRUE`)
- `sent_at_client` (`TIMESTAMPTZ`, NOT NULL)
- `server_seq` (`BIGSERIAL`, NOT NULL)
- `created_at_server` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)

### 3.9 `referrals`, `referral_status_history`, `follow_ups` & `in_app_notifications` (Closed-Loop Care)
- **`referrals`**:
  - `id` (`UUID`, PK)
  - `consultation_request_id` (`UUID`, NOT NULL, FK -> `consultation_requests.id`)
  - `patient_id` (`UUID`, NOT NULL, FK -> `patients.id`)
  - `created_by` (`UUID`, NOT NULL, FK -> `users.id`)
  - `target_facility_type` (`TEXT`, NOT NULL — `'CHC'|'District_Hospital'|'PHC'|'Emergency'`)
  - `target_facility_name` (`TEXT`, NOT NULL)
  - `reason_category` (`TEXT`, NOT NULL — structured enum/category preventing one-word notes)
  - `clinical_summary` (`TEXT`, NOT NULL, `CHECK (char_length(trim(clinical_summary)) >= 15)`)
  - `status` (`TEXT`, NOT NULL DEFAULT `'created'`, `CHECK (status IN ('created','awaiting_acceptance','accepted','appointment_scheduled','patient_attended','feedback_pending','feedback_received','closed'))`)
  - `appointment_date` (`DATE`, nullable)
  - `feedback_notes` (`TEXT`, nullable)
  - `revision` (`INTEGER`, NOT NULL DEFAULT `1`)
  - `server_seq` (`BIGSERIAL`, NOT NULL)
  - `created_at_server` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)
  - `updated_at_server` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)

- **`referral_status_history`**:
  - `id` (`UUID`, PK)
  - `referral_id` (`UUID`, NOT NULL, FK -> `referrals.id`)
  - `from_status` (`ReferralStatus`, nullable)
  - `to_status` (`ReferralStatus`, NOT NULL)
  - `changed_by_user_id` (`UUID`, NOT NULL, FK -> `users.id`)
  - `changed_by_role` (`UserRole`, NOT NULL)
  - `note` (`TEXT`, nullable)
  - `changed_at_server` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)

- **`follow_ups`**:
  - `id` (`UUID`, PK)
  - `consultation_request_id` (`UUID`, NOT NULL, FK -> `consultation_requests.id`)
  - `patient_id` (`UUID`, NOT NULL, FK -> `patients.id`)
  - `scheduled_date` (`DATE`, NOT NULL)
  - `instructions` (`TEXT`, NOT NULL)
  - `status` (`TEXT`, NOT NULL DEFAULT `'scheduled'` — `missed` is computed when listed if `status = 'scheduled'` and `scheduled_date < CURRENT_DATE`, not stored)
  - `revision` (`INTEGER`, NOT NULL DEFAULT `1`)
  - `server_seq` (`BIGSERIAL`, NOT NULL)
  - `created_at_server` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)
  - `updated_at_server` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)

- **`in_app_notifications`** *(in-app only — never SMS, WhatsApp, or email)*:
  - `id` (`UUID`, PK)
  - `recipient_user_id` (`UUID`, NOT NULL, FK -> `users.id`)
  - `event_type` (`TEXT`, NOT NULL)
  - `title` (`TEXT`, NOT NULL)
  - `plain_message` (`TEXT`, NOT NULL)
  - `entity_type` (`TEXT`, NOT NULL)
  - `entity_id` (`UUID`, NOT NULL)
  - `is_read` (`BOOLEAN`, NOT NULL DEFAULT `FALSE`)
  - `read_at` (`TIMESTAMPTZ`, nullable)
  - `created_at_server` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)

### 3.10 `sync_events`, `sync_conflicts` & `audit_logs`
- **`sync_events`** *(single idempotency table)*:
  - `id` (`UUID`, PK)
  - `actor_user_id` (`UUID`, NOT NULL, FK -> `users.id`)
  - `idempotency_key` (`UUID`, UNIQUE, NOT NULL)
  - `entity_type` (`TEXT`, NOT NULL)
  - `entity_id` (`UUID`, NOT NULL)
  - `device_id` (`TEXT`, NOT NULL)
  - `request_hash` (`TEXT`, NOT NULL — SHA-256 of canonical mutation payload)
  - `response_status` (`INTEGER`, NOT NULL)
  - `response_body_json` (`JSONB`, NOT NULL)
  - `created_at` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)

- **`sync_conflicts`**:
  - `id` (`UUID`, PK)
  - `conflict_type` (`TEXT`, NOT NULL, `CHECK (conflict_type IN ('observation_disagreement','revision_mismatch'))`)
  - `entity_type` (`TEXT`, NOT NULL — e.g., `'clinical_observations'`, `'patients'`, `'consultation_requests'`)
  - `entity_id` (`UUID`, NOT NULL)
  - `consultation_request_id` (`UUID`, nullable, FK -> `consultation_requests.id`)
  - `base_revision` (`INTEGER`, nullable)
  - `server_revision` (`INTEGER`, nullable)
  - `server_snapshot_json` (`JSONB`, NOT NULL — for `observation_disagreement`, holds prior observation IDs/values; for `revision_mismatch`, holds current server row)
  - `incoming_payload_json` (`JSONB`, NOT NULL)
  - `incoming_device_id` (`TEXT`, NOT NULL)
  - `incoming_user_id` (`UUID`, NOT NULL, FK -> `users.id`)
  - `status` (`TEXT`, NOT NULL DEFAULT `'open'`, `CHECK (status IN ('open','reviewed','resolved'))`)
  - `resolved_by_user_id` (`UUID`, nullable, FK -> `users.id`)
  - `resolution_notes` (`TEXT`, nullable)
  - `created_at` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)
  - `resolved_at` (`TIMESTAMPTZ`, nullable)

- **`audit_logs`**:
  - `id` (`BIGSERIAL`, PK)
  - `actor_user_id` (`UUID`, nullable, FK -> `users.id`)
  - `actor_role` (`TEXT`, nullable)
  - `action` (`TEXT`, NOT NULL — e.g., `'LOGIN_SUCCESS'`, `'DOCTOR_VERIFIED'`, `'NOTE_FINALIZED'`, `'CONFLICT_DETECTED'`, `'CONFLICT_RESOLVED'`)
  - `target_type` (`TEXT`, nullable)
  - `target_id` (`UUID`, nullable)
  - `metadata_json` (`JSONB`, NOT NULL DEFAULT `'{}'`)
  - `created_at` (`TIMESTAMPTZ`, NOT NULL DEFAULT `NOW()`)

---

## 4. Indexing Strategy

- `patients(server_seq)`, `patients(registered_by_user_id)`
- `consultation_requests(status, created_at_server)`, `consultation_requests(patient_id)`, `consultation_requests(server_seq)`
- `clinical_observations(consultation_request_id, observation_type, recorded_at_client DESC)` — supports fast disagreement checks and vitals timeline rendering
- `sync_conflicts(status, consultation_request_id)` — fast queue badges for doctors and admins
- `follow_ups(patient_id, scheduled_date, status)` — supports missed-appointment and in-app reminder queries
- `audit_logs(created_at DESC, actor_user_id)`
