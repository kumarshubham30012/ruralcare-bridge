# RuralCare Bridge — AI Safety Specification

## 1. Core Mandate

Per `AGENTS.md` and `RESEARCH_NOTES.md` §1.4 & §7:
- **AI assists doctors only.** It is **never** an autonomous clinician or triage engine.
- **Zero external paid AI APIs:** The Gemini API from the earlier plan is superseded (`RESEARCH_NOTES.md` §3, §7). All AI behavior in the prototype runs via a **deterministic, local TypeScript mock adapter** (`server/src/ai/`).
- **Mandatory Draft Isolation:** Every AI output is visibly labelled **`Draft`** and stored in `ai_drafts`, physically separated from `doctor_notes`.

---

## 2. Permitted vs. Prohibited Capabilities

| Capability | Allowed? | Implementation Rule |
| :--- | :--- | :--- |
| **Organize & summarize intake history** | **Allowed** | Summarizes structured symptom cards, duration, patient age/sex, and recorded vitals into a concise bulleted `Draft` for the doctor. |
| **Highlight missing information** | **Allowed** | Deterministic completeness checks (e.g., `"Temperature not recorded"`, `"Symptom duration missing"`). |
| **Flag warning keywords/values for clinician review** | **Allowed** | Simple rule-based highlights (e.g., `"Recorded SpO2 below 92% — flagged for doctor attention"`, `"Symptom note mentions 'chest pain' — flagged for doctor attention"`). |
| **Voice-to-text / translation (P2)** | **Allowed (P2, Mock/Experimental)** | Browser-feature-detected or mock only (`RESEARCH_NOTES.md` §7), labelled experimental and unverified. |
| **Medical diagnosis or differential probability** | **PROHIBITED** | Must never output disease names as diagnoses, likelihood percentages, or "consistent with X" conclusions. |
| **Prescribing or medication/dosage advice** | **PROHIBITED** | Must never suggest drug names, dosages, frequencies, or treatment regimens. |
| **Triage / urgency verdicts ("safe to wait")** | **PROHIBITED** | Must never classify a case as "low priority", "routine", or "safe to delay" (`RESEARCH_NOTES.md` §1.4 `[OUR DESIGN]`). |
| **Direct patient clinical counseling** | **PROHIBITED** | Patients never receive unreviewed AI Drafts as medical guidance (`RESEARCH_NOTES.md` §5 Telemedicine Practice Guidelines **[VERIFY]**). |

---

## 3. Data & UI Separation Architecture

1. **Separate Database Table (`ai_drafts`):**
   - `ai_drafts` tracks `status ('draft'|'approved'|'rejected')`, `is_draft = TRUE`, `is_simulated = TRUE`, `source_observation_ids`, and a fixed non-clinical `disclaimer`.
   - Application services have **no** "copy AI draft into prescription" or auto-approve endpoint. Approving via `POST /api/doctor/consultations/:id/ai-draft/approve` (approved doctors only) requires explicit doctor-authored `assessmentNotes`, creates a separate `doctor_notes` row with `source_ai_draft_id` provenance, and leaves the original `ai_drafts` row intact.
   - Optional browser voice dictation (`SpeechRecognition`) is off by default, feature-detected, requires explicit user consent, and displays a notice that browser speech services may send audio externally.
2. **Role Visibility Rules:**
   - **Doctor view:** Displays `ai_drafts` in a visually distinct container (dashed border, muted amber/slate header) reading: **`DRAFT — AI Assistant Summary (Not Clinical Advice · Doctor Review Required)`**.
   - **Patient view:** **Never displays `ai_drafts`.** Patients see only doctor-approved `doctor_notes`, structured referrals, and follow-ups.
   - **Health Worker view:** Displays intake data they entered and doctor-approved outputs; does not treat `ai_drafts` as clinical guidance.

---

## 4. Emergency Red-Flag Banner (Client-Side Safety Guardrail)

Per `RESEARCH_NOTES.md` §3 (`reprt 2.txt`):
- During symptom/vitals capture, a **deterministic, non-AI threshold & keyword check** triggers a high-contrast banner if danger indicators are present (e.g., severe breathing difficulty, chest pain, unconsciousness/seizure keywords, critically low SpO2).
- **Wording rule:** The banner uses plain, non-diagnostic language:
  > *"Warning signs recorded: If the patient is experiencing a medical emergency, do not wait for an online consultation—seek immediate in-person emergency care at the nearest hospital or call local emergency services."*
- **Non-blocking:** The banner does not prevent saving or syncing the record, nor does it assert a clinical diagnosis.

---

## 5. Verification & Regression Guardrails

- Automated unit tests in `server/tests/` must verify that the deterministic AI adapter:
  1. Always returns `is_draft: true` and the mandatory disclaimer.
  2. Never emits prohibited diagnostic, prescribing, dosage, or `"safe to wait"` phrasing across representative and adversarial inputs.
  3. Produces deterministic, reproducible output for identical input observations.
- Any future LLM integration (out of zero-cost prototype scope) would require passing the same output schema guardrails, explicit human-in-the-loop review, and clinical/legal validation.
