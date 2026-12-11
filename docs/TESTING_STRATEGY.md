# RuralCare Bridge — Testing Strategy

## 1. Testing Principles

Per `AGENTS.md`:
- **Never claim a test passed, or compliance or clinical validation, unless it was actually run and verified.**
- **Fictional test data only:** Test fixtures use synthetic Nabha names and synthetic vitals.
- **Offline & conflict paths are first-class test targets**, not manual afterthoughts.

---

## 2. Test Pyramid & Tooling

| Layer | Tooling | Scope | Target Phase |
| :--- | :--- | :--- | :--- |
| **Unit Tests** | `vitest` | Deterministic AI safety assertions, emergency red-flag rules, IndexedDB outbox ordering/backoff, Zod schema validation, sync conflict/disagreement comparators. | Phases 1, 5, 6, 8 |
| **API & DB Integration** | `vitest` + `supertest` + Docker PostgreSQL | Auth hashing/lockout, server-side RBAC (`patient`/`health_worker`/`doctor`/`admin`), unverified doctor `403`, idempotency replay, `revision_mismatch`, append-only `clinical_observations` immutability. | Phases 2, 3, 7, 9 |
| **Component & Accessibility** | `@testing-library/react` + `vitest` | Touch-target sizing, `Draft` and `SIMULATED` labels, consent gating, EN/HI label rendering, keyboard accessibility. | Phases 4, 6, 9, 10 |
| **End-to-End & Offline E2E** | `playwright` (Chromium) | Golden path across roles, true `context.setOffline(true)` reload + capture + reconnect sync, **two-context two-device conflict simulation**, slow-3G throttling. | Phases 5, 7, 10, 12 |

---

## 3. Critical Verification Scenarios (Must-Pass Gates)

### 3.1 Golden Path E2E (`decisions.md` §3)
1. Worker logs in -> registers fictional patient -> records explicit consent -> captures symptoms + vitals while browser context is **offline** -> reloads page (verifies Service Worker + IndexedDB persistence) -> restores network -> verifies automatic/manual sync -> verifies `ai_drafts` created with `Draft` label.
2. Verified Doctor logs in -> opens queue -> chooses consultation mode -> conducts visibly labelled `SIMULATED` session -> saves `doctor_notes`, structured referral, and follow-up.
3. Worker and Patient log in -> see finalized status, doctor advice, referral status, and follow-up reminder.

### 3.2 Two-Device Conflict & Disagreement Tests (`AGENTS.md`; `RESEARCH_NOTES.md` §1.8)
1. **Observation Disagreement:** Two simulated devices/contexts go offline, record `BP 120/80` (Device A) and `BP 150/100` (Device B) for the same patient, and sync sequentially. Test asserts **both** rows exist in `clinical_observations`, `sync_conflicts` has an `open` `observation_disagreement` record, and the Doctor UI displays both values with a review warning.
2. **Revision Mismatch:** Two contexts cache `Patient P1` at `revision = 1`, go offline, edit `village_locality` differently, and sync sequentially. Test asserts Device A advances `P1` to `revision = 2`, Device B's edit is **not** silently applied over A's edit, a `revision_mismatch` entry is stored in `sync_conflicts`, and manual resolution advances `P1` to `revision = 3`.
3. **Idempotent Retry:** Replaying the exact `POST /api/sync/push` payload with the same `idempotency_key` twice returns `already_applied` and creates exactly **1** database row.

### 3.3 AI Safety & RBAC Security Tests
- **AI Safety:** Feed symptom text containing urgent keywords and ambiguous phrases into `deterministic-rule-v1`; assert output has `is_draft === true`, includes disclaimer, contains no diagnostic verdicts, drug dosages, or `"safe to wait"` statements, and never modifies `doctor_notes`.
- **RBAC Enforcement:** Attempt via direct HTTP (`supertest`) to:
  - Submit `doctor_notes` as `health_worker`, `patient`, or `doctor` with `verification_status = 'pending'` -> must return `403 Forbidden`.
  - Read `ai_drafts` as `patient` -> must return `403 Forbidden`.
  - Verify a doctor as `health_worker` -> must return `403 Forbidden`.
  - Exceed login attempt limit -> must return `429 Too Many Requests` / account lock.

### 3.4 Usability & Low-Bandwidth Evaluation (`RESEARCH_NOTES.md` §2, §4)
- **Usability walkthrough (Phase 12):** Measure task completion and time to prepare a request internally on simulated mobile viewport (`360x800`) using large controls and plain-language labels (`RESEARCH_NOTES.md` §4 `[OUR DESIGN]`). Clearly label any internal walkthrough as developer/team evaluation, **not** a rural field trial.
- **Network benchmark (Phase 11–12):** Measure actual payload byte sizes (uncompressed vs HTTP gzip) and batch sync latency under Playwright network throttling before quoting any sync performance figures (`RESEARCH_NOTES.md` §2, §6).
