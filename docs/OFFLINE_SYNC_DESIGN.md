# RuralCare Bridge — Offline Sync Design

## 1. Goals & Constraints

- Frontline workers must never be blocked by network loading screens during registration, consent, or vitals/symptom capture (`RESEARCH_NOTES.md` §2).
- Offline captures survive page reloads, browser restarts, and multi-day disconnects via **IndexedDB** + **Service Worker** app-shell caching.
- Retries never duplicate clinical rows (`idempotency_key` + client `UUID`).
- Conflicting offline actions from two devices **never silently overwrite** clinical observations or record edits (`AGENTS.md`; `RESEARCH_NOTES.md` §1.8).

---

## 2. Client IndexedDB Architecture

Database name: `ruralcare_bridge_local_v1`

### Object Stores
1. `meta` — `device_id` (generated once per browser install via `crypto.randomUUID()`), `last_pull_seq` (`number`), `last_sync_at` (`ISO timestamp`), `active_user_session_meta`.
2. `patients` — Cached patient records keyed by `id` (`UUID`), including `revision`, `sync_state` (`'synced' | 'pending' | 'conflict'`), `server_seq`.
3. `consent_records` — Immutable consent entries keyed by `id` (`UUID`).
4. `consultation_requests` — Local + synced requests keyed by `id` (`UUID`).
5. `clinical_observations` — Append-only observations keyed by `id` (`UUID`), indexed by `consultation_request_id` and `observation_type`.
6. `doctor_notes`, `referrals`, `follow_ups`, `ai_drafts`, `consultation_messages` — Read-only local cache populated from `pull` sync so workers and patients can inspect updates offline.
7. `sync_conflicts` — Open disagreements and revision mismatches flagged for review.
8. `sync_outbox` — Ordered mutation queue keyed by `outbox_seq` (auto-increment local sequence) with fields:
   - `idempotency_key` (`UUIDv4`, generated at write time, never regenerated on retry)
   - `entity_type` (`'patient' | 'consent' | 'consultation_request' | 'observation' | 'message' | 'referral_status' | 'follow_up_status'`)
   - `operation` (`'create' | 'update'`)
   - `entity_id` (`UUID`)
   - `expected_revision` (`number | null`)
   - `payload` (`JSON`)
   - `created_at_client` (`ISO timestamp`)
   - `attempt_count` (`number`)
   - `next_retry_at` (`ISO timestamp`)
   - `status` (`'queued' | 'in_flight' | 'failed_permanent' | 'conflict'`)

---

## 3. Dependency Ordering & Batch Sync Protocol

### 3.1 Push (`POST /api/sync/push`)
- Client reads up to `N` ready items from `sync_outbox` ordered by `outbox_seq` (configurable batch size, e.g. 25 items per request, keeping parent entities such as `patient` and `consent` ahead of dependent `consultation_request` and `clinical_observations`).
- **Optional Compression (P1):** Standard HTTP `gzip` response compression and optional gzip-compressed request body (`Content-Encoding: gzip`) can be benchmarked under simulated weak networks (`RESEARCH_NOTES.md` §2 notes compression/batching as hypotheses to measure, not pre-claimed gains).
- Server processes each mutation inside a **PostgreSQL transaction** (or per-item savepoint within the batch transaction so one conflict does not discard valid independent items):
  1. **Authorization Check:** Verify authenticated `actor_user_id` and `role` have permission for `entity_type` and `operation`.
  2. **Idempotency Check:** Query `sync_idempotency_keys` by `(actor_user_id, idempotency_key)`.
     - If found and `request_hash` matches -> return cached result (`status: 'already_applied'`).
     - If found and `request_hash` differs -> reject (`422 idempotency_key_reused_with_different_payload`).
  3. **Entity Processing:**
     - **Create (`patient`, `consent`, `consultation_request`, `message`):** Insert with client UUID and `revision = 1`.
     - **Append (`clinical_observations`):** Insert new immutable row (`clinical_observations`), then run **Observation Disagreement Detection** (§4.1).
     - **Update (`patient`, `consultation_request`, `referral_status`, `follow_up_status`):** Compare `expected_revision` against `current.revision` (`SELECT ... FOR UPDATE`). If equal -> apply update and set `revision = revision + 1`. If unequal -> run **Revision Conflict Preservation** (§4.2).
  4. **Record Idempotency Key:** Save result in `sync_idempotency_keys`.
  5. **Trigger Deterministic AI Draft:** For newly created or newly observed `consultation_requests`, regenerate `ai_drafts` (`is_draft = true`).
- Response returns per-item outcomes: `{ idempotency_key, entity_id, outcome: 'applied' | 'already_applied' | 'conflict_preserved' | 'disagreement_flagged' | 'rejected', new_revision, server_seq, conflict_id? }`.

### 3.2 Pull (`GET /api/sync/pull?since_seq=<bigint>`)
- Client sends `last_pull_seq` stored in IndexedDB `meta`.
- Server returns only records modified at `server_seq > since_seq` that the authenticated user is authorized to access (RBAC-filtered by role and patient/facility scope).
- Client merges returned snapshots into IndexedDB, advances `last_pull_seq`, and avoids overwriting local records that still have pending mutations in `sync_outbox`.

---

## 4. Two-Device Conflict & Disagreement Rules

### 4.1 Append-Only Observation Disagreements (Two Measurements)
- **Trigger:** When a newly synced `clinical_observations` row is inserted for `(consultation_request_id, observation_type)` (or same `patient_id` within a configurable time window, e.g. 6 hours) and another synced observation already exists for that `observation_type` with a meaningfully different `value_json` (for example, BP `120/80` vs `150/100`).
- **Behavior:**
  - **Both observations are kept** in `clinical_observations`. Neither is rejected or modified.
  - Server creates a `sync_conflicts` row (`conflict_type = 'observation_disagreement'`, `status = 'open'`) referencing both observation snapshots, timestamps, workers, and `device_id`s.
  - Both observations appear in the Doctor's case view and Worker's status view with a warning badge.
  - **Resolution:** Only a verified Doctor (or authorized reviewer) marks the disagreement `reviewed` with an explanatory note; original observation rows remain immutable.

### 4.2 Revision Mismatch Conflicts (Competing Edits to Same Mutable Field)
- **Trigger:** Client submits `operation = 'update'` with `expected_revision = R`, while PostgreSQL row has `revision > R`.
- **Behavior:**
  - Server **does NOT overwrite** the committed server row.
  - Server inserts a `sync_conflicts` row (`conflict_type = 'revision_mismatch'`, `base_revision = R`, `server_revision = current.revision`, `server_snapshot_json`, `incoming_payload_json`, `status = 'open'`) and sets `has_unresolved_conflict = true` on the target row.
  - Client removes the mutation from active retry queue (moving it to `'conflict'` state / `sync_conflicts` store) so it stops retrying blindly.
  - **Resolution:** Reviewer views side-by-side diff (`Server Version` vs `Offline Device B Version`), chooses or merges fields, and submits a conflict-resolution request citing `conflict_id` and `expected_revision = current.revision`. Server updates the record, increments `revision`, clears `has_unresolved_conflict` (if no other open conflicts exist), and logs `CONFLICT_RESOLVED` in `audit_logs`.

---

## 5. Retry, Backoff & Service Worker Boundaries

- **Backoff schedule:** Exponential backoff with jitter (`2s -> 4s -> 8s -> 16s -> 32s`, capped at `5m`) on network errors or `5xx`/`503` (including Render free-tier cold-start wakeups).
- **Permanent failures (`400`/`403`/`422`):** Marked `failed_permanent` in outbox and surfaced to the worker rather than looping indefinitely.
- **Session expiry while offline:** Outbox items remain safely queued in IndexedDB; once reconnected, if the server returns `401 Unauthorized`, the UI prompts the worker to re-authenticate without discarding queued clinical records, then resumes syncing under the refreshed session.
