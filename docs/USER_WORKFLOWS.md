# RuralCare Bridge — User Workflows

This document specifies the **P0 Golden Path** (`decisions.md` §3) and the **Two-Device Conflict & Observation Disagreement Scenario** (`AGENTS.md`; `RESEARCH_NOTES.md` §1.8). All actors, patients, and clinical entries in the prototype are **fictional**.

---

## 1. Golden Path (P0 End-to-End Flow)

```mermaid
flowchart LR
  A["1. Worker Login (Online/Cached Session)"] --> B["2. Register Fictional Patient (Offline OK)"]
  B --> C["3. Capture Explicit Consent (Offline OK)"]
  C --> D["4. Record Symptoms & Vitals (Offline OK)"]
  D --> E["5. Save to IndexedDB Outbox"]
  E --> F["6. Sync to Express API + PostgreSQL"]
  F --> G["7. Deterministic AI Draft Generated"]
  G --> H["8. Doctor Queue & Mode Choice"]
  H --> I["9. Simulated Consultation Session"]
  I --> J["10. Doctor Notes, Referral & Follow-up"]
  J --> K["11. Patient & Worker View Status"]
```

### Step-by-Step Walkthrough

1. **Worker Login (`health_worker`)**
   - Worker signs in online (or resumes a valid cached local session offline with clear session-expiry awareness).
   - Server validates credentials and returns role `health_worker` and facility metadata (e.g., fictional Nabha sub-centre).

2. **Fictional Patient Registration (Offline-Capable)**
   - Worker searches locally cached patients in IndexedDB first to avoid duplicates.
   - If new, worker enters fictional patient details (display name, age/year of birth, gender, village/locality in Nabha, optional phone, preferred language).
   - Client assigns `patient_id` (UUIDv4), `revision = 1`, and `created_at_client`.

3. **Informed Consent Capture (Offline-Capable)**
   - System displays a plain-language consent notice covering: prototype/fictional scope, who can view records, offline storage on the device, and that AI outputs are drafts for doctor review only.
   - Worker confirms patient consent (assisted mode) and client creates an immutable `consent_records` entry (`consent_id` UUIDv4, `consent_version`, `captured_by_user_id`, `captured_at_client`).

4. **Symptoms & Vitals Capture (Offline-Capable)**
   - Worker selects plain-language symptom cards (e.g., fever, cough, headache, breathlessness) and optional structured duration/notes.
   - If deterministic danger-sign keywords/thresholds are entered (e.g., chest pain, severe shortness of breath, very low SpO2), the UI immediately displays an **Emergency Care Warning Banner** advising immediate in-person emergency referral—without diagnosing or blocking submission.
   - Worker records vital signs (e.g., BP, temperature, SpO2, pulse). Each measurement is created as an **append-only** `clinical_observations` record with its own `observation_id` UUIDv4 and `device_id`.

5. **Save Offline to IndexedDB Outbox**
   - When offline (`navigator.onLine === false`) or on failed network call, patient, consent, consultation request (`status = 'queued_local'`), and observations are written atomically to IndexedDB.
   - Each pending mutation is added to the `sync_outbox` store with a unique `idempotency_key` (UUIDv4) and `expected_revision`.
   - UI confirms **"Saved Offline — Pending Sync (N items)"** with zero blocking loading screens (`RESEARCH_NOTES.md` §2).

6. **Background / Manual Sync on Reconnect**
   - When connectivity returns (`online` event, Service Worker sync where supported, or worker tapping **"Sync Now"**), the client sends queued outbox batches to `POST /api/sync/push`.
   - Server verifies role permissions, enforces idempotency keys, commits records in PostgreSQL, transitions consultation status to `awaiting_doctor_review`, and returns assigned server timestamps and sync cursors.

7. **Deterministic AI Draft Generation**
   - Upon server persistence of the consultation request, the server invokes the deterministic mock AI adapter (`AI_SAFETY.md`) to populate `ai_drafts`:
     - Structured history summary from symptom cards + text
     - Missing-information prompts (e.g., "Temperature not recorded")
     - Rule-based warning highlights for clinician attention
   - Stored exclusively in `ai_drafts` with `is_draft = true`.

8. **Doctor Queue & Mode Selection (`doctor`)**
   - A server-verified fictional doctor views the prioritized consultation queue.
   - Doctor opens the case, seeing: patient summary, consent status, append-only vitals timeline, any conflict/disagreement flags, and the clearly badged **`AI Draft (Not Clinical Advice)`** panel.
   - The UI shows last-known connectivity hints and suggested modes (`video`, `audio`, `text`, `asynchronous`), **but the doctor explicitly picks the consultation mode** (`decisions.md` §3; `RESEARCH_NOTES.md` §1.1).

9. **Simulated Consultation Session**
   - Workspace opens in the selected mode (`video`, `audio`, `text`, or `asynchronous`), displaying a persistent **`SIMULATED SESSION — NO LIVE MEDIA`** banner for video/audio (`AGENTS.md`).
   - Doctor and worker/patient exchange structured text/async messages if applicable.

10. **Doctor-Approved Notes, Structured Referral & Follow-Up**
    - Doctor records `doctor_notes` (clinical assessment notes, plain-language advice/prescription) — stored separately from `ai_drafts`.
    - If referral is needed, doctor completes a structured referral template (target facility tier, structured reason, clinical summary, status = `pending`).
    - Doctor schedules a follow-up date (`follow_ups` status = `scheduled`).
    - Consultation status updates to `completed` (or `referred`).

11. **Patient & Worker Status Visibility**
    - On next sync/refresh, both Health Worker and Patient views display: consultation status, fictional doctor's identity & qualification, doctor-approved advice/prescription, structured referral status tracker, and in-app follow-up reminders.

---

## 2. Two-Device Conflict & Disagreement Scenario (P0)

RuralCare Bridge distinguishes between **two clinical observations** (never a overwrite conflict) and **two competing edits to the same mutable record** (a true revision conflict). Both scenarios must work without data loss.

### Scenario A: Two Independent Vital Measurements (Append-Only Observation Disagreement)

**Precondition:** Fictional patient *P1* is already synced on both **Device A** (Worker A) and **Device B** (Worker B).

1. **Offline on Device A:** Worker A measures and records Blood Pressure = `120/80 mmHg` at `10:05`. Saved locally as `obs_A` (`observation_id = uuid-A`, `device_id = dev-A`).
2. **Offline on Device B:** Worker B measures and records Blood Pressure = `150/100 mmHg` at `10:12` for the same patient/consultation. Saved locally as `obs_B` (`observation_id = uuid-B`, `device_id = dev-B`).
3. **Device A syncs first:** Server inserts `obs_A` into `clinical_observations`. No disagreement yet.
4. **Device B syncs second:** Server inserts `obs_B` into `clinical_observations` (append-only). Server detects an existing recent observation of type `blood_pressure` for the same patient/consultation with a differing value (`120/80` vs `150/100`) from another device/entry.
5. **Preservation & Flagging:**
   - **Both** `obs_A` and `obs_B` remain intact and visible in `clinical_observations`.
   - Server links them under a `disagreement_group_id` and creates a `sync_conflicts` review item (`conflict_type = 'observation_disagreement'`, `status = 'open'`).
   - Doctor queue and case view display a prominent warning badge: **"Conflicting Readings Flagged (2 BP entries: 120/80 vs 150/100)"**.
6. **Clinician Review:** Doctor views both readings with timestamps and worker/device attribution, selects which reading(s) inform their clinical note, and marks the disagreement `reviewed_by_doctor` with a review comment. **Neither original observation is deleted or overwritten.**

### Scenario B: Competing Edits to the Same Mutable Record (Revision Mismatch)

**Precondition:** Patient *P1* exists on Server at `revision = 1` (`phone = "9876500001"`, `village = "Nabha Ward 2"`). Both Device A and Device B cached `P1` at `revision = 1`.

1. **Offline on Device A:** Worker A updates `P1.village = "Nabha Ward 3"` (`expected_revision = 1`).
2. **Offline on Device B:** Worker B updates `P1.village = "Bhadson Road"` (`expected_revision = 1`).
3. **Device A syncs first:** Server sees `expected_revision (1) === current.revision (1)`. Updates `P1.village = "Nabha Ward 3"` and increments `revision` to `2`.
4. **Device B syncs second:** Server sees `expected_revision (1) !== current.revision (2)`.
   - Server **does NOT silently overwrite** `"Nabha Ward 3"`.
   - Server persists the competing payload in `sync_conflicts` (`conflict_type = 'revision_mismatch'`, `base_revision = 1`, `server_revision = 2`, `server_snapshot_json`, `incoming_payload_json`, `status = 'open'`).
   - Server sets `has_unresolved_conflict = true` on `P1` and returns conflict metadata in the sync response.
5. **Resolution:** Worker or Admin reviews both versions side-by-side (`"Nabha Ward 3"` vs `"Bhadson Road"`), picks or merges the final field value, and submits a resolution against `expected_revision = 2`, advancing `revision` to `3` and marking the conflict `resolved` while keeping the audit trail in `sync_conflicts`.

```mermaid
sequenceDiagram
  participant A as Device A (Offline)
  participant B as Device B (Offline)
  participant S as Express API + PostgreSQL
  participant D as Doctor / Reviewer

  Note over A,S: Patient P1 at revision 1
  A->>A: Record BP 120/80 (obs_A) & Edit village (rev 1)
  B->>B: Record BP 150/100 (obs_B) & Edit village (rev 1)
  A->>S: Sync push (obs_A, edit rev=1)
  S-->>A: Accepted (obs_A saved; P1 -> rev 2)
  B->>S: Sync push (obs_B, edit rev=1)
  S->>S: Insert obs_B + flag observation_disagreement
  S->>S: Detect rev 1 != 2 -> store sync_conflicts (revision_mismatch)
  S-->>B: Sync ack with conflict/disagreement flags
  D->>S: Review both BP readings & resolve village conflict
  S-->>D: Audit preserved; P1 -> rev 3; flags marked reviewed
```
