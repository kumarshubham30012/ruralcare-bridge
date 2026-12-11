# RuralCare Bridge — Risks & Dependencies

## 1. Risk Register

| ID | Category | Risk Description | Impact | Likelihood | Mitigation Strategy |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **RSK-01** | **Clinical Safety** | User mistakes deterministic AI `Draft` or simulated consultation for real clinical diagnosis or live doctor care. | High | Medium | Mandatory **`Draft`** isolation in `ai_drafts` table + UI badges; persistent **`SIMULATED`** banners; fictional-only data rule; emergency care warning banner. |
| **RSK-02** | **Data Integrity** | Two offline devices overwrite each other's vitals or patient edits during sync. | High | High | Client UUIDs, `idempotency_key` deduplication, append-only `clinical_observations` with disagreement flagging, and `expected_revision` checks preserving `sync_conflicts`. |
| **RSK-03** | **Offline Storage** | Browser evicts IndexedDB/Cache Storage under low-disk conditions or shared-device logout before sync completes. | Medium | Medium | Surface pending outbox count prominently; warn before clearing local cache on logout if outbox is non-empty; request `navigator.storage.persist()` where supported. |
| **RSK-04** | **Browser Fragmentation** | Background Sync API and `SpeechRecognition` (P2) are unsupported on iOS Safari or offline browsers. | Medium | High | Foreground `online` event listener + manual **"Sync Now"** button as primary reliable path; manual text/cards always work without Speech API. |
| **RSK-05** | **Free-Tier Hosting Limits** | Render Free spins down after 15 min idle (~1 min cold start); Render Free Postgres deletes after 30 days; Supabase pauses after 7 days inactivity. | Medium | High | Use **Docker Compose local PostgreSQL** as primary dev/demo target; prefer **Neon Free** if cloud DB is used; exponential retry backoff in client outbox handles cold starts gracefully. |
| **RSK-06** | **Security / Shared Device** | Unattended logged-in browser exposes cached fictional patient data in IndexedDB. | Medium | Medium | Shift-scoped session expiry, explicit logout cache-wipe option, server-side RBAC, login rate limiting. |
| **RSK-07** | **Research & Legal Claims** | Prototype docs or presentations overstate unverified sources (`[VERIFY]`) or imply legal compliance / clinical validation. | High | Medium | Explicit `[VERIFY]` tagging across docs, `KNOWN_LIMITATIONS.md` checklist, strict adherence to `RESEARCH_NOTES.md` §6 & §7 non-claims. |

---

## 2. Key Technical & External Dependencies

### Internal / Local Toolchain (Zero Cost)
- **Node.js (v24.x observed) & npm (v11.x observed):** Runtime and package management.
- **Docker (`/opt/homebrew/bin/docker` observed):** Runs local PostgreSQL 16 container cleanly without modifying host OS services.
- **Browser APIs:** IndexedDB, Service Worker, `crypto.randomUUID()`, `navigator.onLine`, Fetch API, and optional `SpeechRecognition` (P2).

### Research & Regulatory Verification Dependencies (`[VERIFY]`)
Before any external presentation, field pilot, or non-prototype use, the following unverified items from `RESEARCH_NOTES.md` must be resolved:
1. **Common Review Mission (`Report 3.txt`):** Confirm report date and individual claims against the primary government document; remove reliance on secondary citation numbers (`RESEARCH_NOTES.md` §2, §7).
2. **MediLink / Nabha paper (`Cons of the Existing Solution - Med.txt`):** Verify MediLink performance claims beyond the public abstract (`RESEARCH_NOTES.md` §1).
3. **Digisahayam study (Jose et al., BMC Primary Care, Oct 2024):** Verify cited study details against the published paper (`RESEARCH_NOTES.md` §5, §7).
4. **Moray (2025) introduction statistics:** Verify any cited background healthcare/internet figures against original sources (`RESEARCH_NOTES.md` §4).
5. **Telemedicine Practice Guidelines (25 March 2020) & DPDP Rules 2025:** Verify exact requirements, commencement dates, and obtain legal counsel before any real-patient deployment (`RESEARCH_NOTES.md` §5, §7).
