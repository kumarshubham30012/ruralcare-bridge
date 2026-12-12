# RuralCare Bridge — Known Limitations & Scope Boundaries

## 1. Prototype & Clinical Boundaries (`AGENTS.md`; `RESEARCH_NOTES.md` §6, §7)

1. **Not Clinically Validated or Regulatory-Approved:** RuralCare Bridge is a software engineering prototype. It is **not** certified, clinically validated, or legally audited for compliance with the **Telemedicine Practice Guidelines (25 March 2020) [VERIFY]** or **Digital Personal Data Protection (DPDP) Rules 2025 [VERIFY]**. Formal legal and clinical review is required before any real-patient pilot.
2. **Fictional Data Only:** The database, seeds, and UI demonstrations contain strictly fictional personas and synthetic health data.
3. **Simulated Doctor Verification:** Admin verification of fictional doctor credentials (`full_name`, `qualification`, `registration_number`) is a workflow demonstration only. It does **not** integrate with the National Medical Register or any state medical council (`RESEARCH_NOTES.md` §1.7, §6).
4. **Simulated Video & Audio Sessions:** Video and audio consultation modes are UI simulations visibly labelled **`SIMULATED`** (`AGENTS.md`). There is no live WebRTC SFU/TURN media streaming infrastructure under the zero-cost constraint.
5. **Deterministic Mock AI Only:** The AI assistant uses local rule-based heuristics (`deterministic-rule-v1`) rather than an LLM (`RESEARCH_NOTES.md` §3, §7). It generates `Draft` summaries, missing-field prompts, and keyword flags only, and cannot perform clinical reasoning, diagnosis, prescribing, or triage.

---

## 2. Functional & Technical Limitations

6. **No External Messaging or Paid Gateways:** Reminders and notifications are **in-app only** (`RESEARCH_NOTES.md` §7). SMS alerts, WhatsApp, email relays, and SMS OTP are excluded under the zero-cost rule (`RESEARCH_NOTES.md` §1.5).
7. **No Multi-Factor Authentication (MFA):** MFA for doctors is deferred to future scope (`RESEARCH_NOTES.md` §7).
8. **Voice & Translation Constraints (P2):** Voice guidance and speech-to-text are P2 and rely on browser `SpeechRecognition` / `speechSynthesis` feature detection or mock fallbacks (`RESEARCH_NOTES.md` §7). Browser Speech APIs frequently require internet connectivity unless OS/browser on-device language packs are pre-installed, and browser support varies across Chrome, Safari, and Firefox.
9. **Background Sync Browser Limits:** Automatic background sync (`SyncManager`) is unsupported in several browsers (notably iOS Safari). Reliable syncing depends on foreground `online` triggers and the manual **"Sync Now"** action.
10. **Shared-Device Local Cache Risk:** Offline records sit in browser IndexedDB between syncs. On shared devices, data confidentiality depends on users locking the device and using the logout cache-clear workflow.
11. **Free-Tier Hosting Tradeoffs:** If hosted on free cloud tiers rather than local Docker: Render Free web services spin down after 15 minutes of idle time (~1 minute cold start), Render Free PostgreSQL expires after 30 days, and Supabase Free pauses after 7 days of inactivity (`TECH_STACK_AND_FREE_TIER.md`).
12. **Facility-Scoped Worker Access & Simulated Attachments (Phase 4):** Health-worker patient search and reads are strictly scoped to the worker's `facility_id`; self-registered patients without a facility assignment cannot be looked up across facilities by workers yet. Report uploads store simulated metadata (`simulatedAttachmentsJson`) only—no real files are uploaded or stored.

---

## 3. Research & Evidence Limitations (`RESEARCH_NOTES.md` §2, §4, §5, §7)

12. **No Primary Field Research Conducted:** Personas and workflows are derived from four secondary research notes in `RESEARCH_NOTES.md` and `decisions.md` §2; no Nabha user interviews or field trials have been performed.
13. **Does Not Solve Infrastructure or Workforce Shortages:** Software cannot fix doctor shortages, clinic staffing gaps, or cellular tower coverage (`RESEARCH_NOTES.md` §2, §6).
14. **Unverified External Claims (`[VERIFY]`):**
    - MediLink performance claims beyond the public abstract (`RESEARCH_NOTES.md` §1).
    - Common Review Mission (`Report 3.txt`) date and extracted claims, plus cited Ghana ease-of-use notes (`RESEARCH_NOTES.md` §2, §7).
    - Digisahayam (Jose et al., Oct 2024) figures and transferability outside its original setting (`RESEARCH_NOTES.md` §5, §7).
    - Moray (2025) introduction background statistics, plus the study's own non-representative purposive sample and labeling inconsistencies (`RESEARCH_NOTES.md` §4).
    - Telemedicine Practice Guidelines (2020) and DPDP Rules (2025) primary legal details (`RESEARCH_NOTES.md` §5, §7).
15. **Future Integrations Out of Scope:** Specialist doctor-to-doctor networks, ABDM/ABHA integration, Bluetooth/USB medical-device capture, and population analytics are deferred beyond the prototype (`RESEARCH_NOTES.md` §1.2, §3).
