# RuralCare Bridge: Research Notes

Extracted from the research files, which are archived outside this repo. Everything here is paraphrased from those files. Items marked **[VERIFY]** are not confirmed by a primary source we hold. Items marked **[OUR DESIGN]** are our own decisions, not research findings.

Rules for anyone using this file (including the coding agent):
- Do not present anything here as proof that RuralCare Bridge works. These sources describe problems and proposals, not results of our prototype.
- Do not invent statistics, interviews or outcomes.
- Cite the source file for every research-based claim in docs and slides.

---

## 1. Source: `Cons of the Existing Solution - Med.txt` (MediLink analysis)

Nature of the source: our own analysis of weaknesses in the MediLink approach (Nabha, Punjab) and proposed fixes. It is not the MediLink paper. We hold only the paper's public abstract and these notes, so MediLink's own performance claims are **[VERIFY]**.

### Problems and proposed responses

1. **Unreliable internet** -> offer multiple consultation modes:
   - Video: good internet and a case needing visual examination.
   - Audio: slow internet.
   - Text: very weak internet.
   - Asynchronous: doctor and patient not online at the same time.
   - **[OUR DESIGN]** The system may show network status and suggest available modes, but the doctor decides which mode is clinically appropriate. A weak connection must not force an unsuitable mode.
2. **Shortage of qualified doctors** -> a doctor network: partner with Community Health Centres, district hospitals and medical colleges; doctor-to-doctor consultation (for example PHC doctor to cardiologist, dermatologist, radiologist). Specialist network is **future scope** for us.
3. **Low digital literacy** -> voice-first interface with recorded guidance in a comfortable language, plus a simple dashboard.
4. **AI inaccuracy** -> build an AI assistant for doctors, not an AI doctor. The AI may: collect symptoms, convert voice to text, organize history, summarize, highlight missing information, and flag possible warning signs for clinician review.
   - **[OUR DESIGN]** "Flag for clinician review" means highlighting text for the doctor using simple rules. No triage decisions, no diagnosis, no "safe to wait" judgement.
5. **Privacy and security** -> secure password hashing, OTP where appropriate, multi-factor authentication for healthcare professionals, session expiry, login attempt limits, device/session management, account recovery.
   - **[OUR DESIGN]** SMS-based OTP usually costs money, so it is out of scope under the zero-cost rule. Password hashing, session expiry, login limits and role checks are in scope.
6. **High development cost** -> use open-source tools. The note lists Flutter, FastAPI, PostgreSQL, SQLite, Firebase Auth, OpenStreetMap. **[OUR DESIGN]** Our stack differs: React PWA, Express + TypeScript, PostgreSQL, IndexedDB.
7. **Medical and legal responsibility** -> before approving a doctor: collect full name, medical qualification and registration number; verify against the official medical register; review professional details; approve only after due diligence.
   - **[OUR DESIGN]** In the prototype, doctor verification is a demo workflow with fictional doctors. We must not claim real credential verification.
8. **Conflicting offline records** -> example: Worker A records blood pressure 120/80 offline, Worker B records 150/100 for the same patient on another device, both sync. Rule: never automatically overwrite conflicting medical information; preserve both entries and flag the disagreement for review.
   - **[OUR DESIGN]** Two independently measured values are two observations, not an edit conflict. A true conflict is two competing edits to the same logical record or revision.

---

## 2. Source: `Report 3.txt` (Common Review Mission notes, per our notes dated November 2025)

Nature of the source: our extracted summary with citation numbers ([4], [13] and so on) that point to sources we do not hold. It is not the original government report. Confirm every claim against the actual report before using it in the final presentation. **[VERIFY]**

### Findings listed in the notes
- Teleconsultation is underused at facilities; eSanjeevani specifically noted as underutilized in Bihar.
- Poor internet connectivity affects remote facilities; infrastructure challenges highlighted in Saran and Munger (Bihar).
- Doctors and specialists not always sufficiently available; wider human-resource challenges in Saran and Munger.
- Referral feedback and follow-up systems are inconsistent across facilities.
- Healthcare workers need better training and tighter integration of telehealth into daily workflow.

### Implications in the notes
- Offline-first data capture so frontline workers are not blocked by loading screens.
- Asynchronous store-and-forward review so specialists need not be online at the same time as the clinic.
- Closed-loop structured referrals: guided templates (the notes say vague one-word referral notes like "pain" or "headache" stall care) with a status tracker and a portable record.
- Guided, low-friction UI: large touch targets, symptom cards. The notes cite field research from Ghana on ease of use and workflow fit. **[VERIFY]**

### Engineering ideas in the notes (hypotheses, not findings)
- Delta sync, GZIP compression (about 2 KB to about 400 bytes), batching up to 50 records, priority queue for critical patients, automatic modality switching when a live consultation degrades.
- **[OUR DESIGN]** Treat all of these as hypotheses to benchmark under simulated weak networks. Do not present any number as an achievement until measured.

### Limits
- Findings are about Bihar. The Nabha (Punjab) paper is a different population. Pick one target community for field validation and use the other only as comparative evidence.
- Never claim the app fixes doctor shortages or poor physical infrastructure.

---

## 3. Source: `reprt 2.txt` (our earlier project plan)

Status: **partly superseded.** The backend decision is now Express + PostgreSQL. Firebase and the Gemini API are not used. AI is a deterministic mock adapter first.

### Still valid
- Objective: offline-first, multilingual platform connecting rural patients with qualified doctors through community health workers.
- Four modules:
  - Patient: register, symptoms by voice or text, consultations, records, prescriptions, follow-ups.
  - Health worker: register patients, record symptoms and vitals, submit requests, track missed appointments.
  - Doctor: history, request queue, consultations, prescriptions, follow-up scheduling.
  - Admin: verify doctors, manage users, monitor activity.
- Key features: offline requests that sync automatically, Hindi/English voice interaction, AI for transcription, translation and summaries (not diagnosis), secure records, doctor verification and role-based access, follow-up reminders and referral tracking, emergency warnings directing patients to immediate care.
- Workflow: Patient or worker enters symptoms -> AI structures information -> consultation request -> doctor reviews -> consultation -> prescription -> follow-up.
- Claimed differentiators: works with unstable internet; supports patients who cannot use smartphones alone; multilingual voice assistance; focus on missed appointments and continuous follow-up; connects patients with doctors without replacing them with AI.
- Future scope: ABDM integration, medical-device integration, specialist network, analytics.

### Superseded
- React + Tailwind + PWA + IndexedDB stay. Firebase and the Gemini API do not. Figma is optional.

---

## 4. Source: `s44155-025-00250-0.pdf` (Moray, 2025)

Citation: Rashmy Moray, "An investigation of factors impacting the acceptance of telehealth in rural India", Discover Social Science and Health, 2025, 5:103. DOI 10.1007/s44155-025-00250-0. License: CC BY-NC-ND 4.0 (do not share adapted copies of the paper).

### Study design
- Extended Technology Acceptance Model with: state of technological conditions, digital divide, technology literacy, technology anxiety, resistance to use, privacy issues, perceived risk, perceived ease of use, perceived usefulness, usage intention.
- Structured questionnaire circulated to more than 300 people in and around Pune, Maharashtra; 285 valid responses used. Purposive (non-probability) sampling of rural residents able to operate basic ICT devices. Analysed with structural equation modelling.

### Sample (Table 1)
- 77% male, 23% female; 57% aged 30 to 40; 66% hold a bachelor's degree.
- 68% rural, 24% sub-urban, 8% urban; 53% reported having internet access, 47% did not.

### Findings (paraphrased)
- Better technological conditions go with a smaller digital divide and lower perceived risk; they were also linked to privacy concerns.
- Digital divide is linked to lower technology literacy.
- Technology literacy was a strong driver of perceived ease of use and perceived usefulness.
- Perceived ease of use and perceived usefulness both significantly predict intention to use telehealth.
- Technology anxiety is linked to resistance to using technology.
- Not significant in this study: technological conditions to technology literacy and to resistance; resistance to usefulness and to usage intention; privacy issues to perceived risk.
- The authors suggest rural respondents may still prefer in-person consultation, and recommend awareness programs, digital-skills education and better infrastructure.

### Limits (state these in the project)
- Not representative of all rural India: sample is purposive, skewed male and educated, and the authors note it largely consisted of urban-based rural residents, mostly not from healthcare.
- Survey of acceptance, not a study of clinical effectiveness or of any specific app.
- The paper has some labeling inconsistencies (ease of use and usefulness labels are swapped in places; a fit-criterion threshold is printed unusually). Cite the main findings, not individual numerical values.
- Background statistics in its introduction (for example doctor-patient ratios, rural facility shortages, internet coverage) are cited from other sources. **[VERIFY]** before reuse.

### What it means for the product **[OUR DESIGN]**
- Simple navigation, large controls, short plain-language text.
- Clear onboarding and voice guidance where supported.
- Transparent privacy information at the point of consent.
- Support a health-worker-assisted mode instead of assuming every patient can use the app alone.
- Plan usability testing: task completion and time to prepare a request.

---

## 5. Sources referred to but not yet in the repo

Add your own notes on these (what you read, link, limits) before the final presentation.
- Nabha / MediLink paper (IEEE, DOI 10.1109/IC2SDT68218.2025.11383666). Only the public abstract is known.
- Digisahayam assisted telemedicine study (Jose et al., BMC Primary Care, October 2024). Per the blueprint: assisted model with trained health workers, structured history, point-of-care diagnostics, decision support, referral and follow-up, training and SOPs; 11,388 patients and 26,998 consultations across three clinics. **[VERIFY]** against the paper.
- Telemedicine Practice Guidelines (25 March 2020): consent, identification, doctor decides the mode, no AI counselling or prescribing, doctor details displayed. **[VERIFY]**
- Digital Personal Data Protection Rules 2025: notice, purpose, consent. Check commencement dates and get legal advice before any real deployment. **[VERIFY]**

---

## 6. Claims we must never make

- That the prototype is clinically validated, approved or compliant with any law or guideline.
- That it reduces doctor shortages, fixes infrastructure, or improves health outcomes.
- That any performance number (compression, batching, sync speed) is achieved before we measure it.
- That user interviews or field trials took place unless they actually did.
- That doctor verification is official. It is a fictional demo workflow.
- That a simulated video or audio call is a real consultation.

---

## 7. Corrections and scope notes (read these first)

- Section 3 (earlier project plan): voice, transcription and translation are P2 and mock or browser-feature-detected only. Reminders and notifications are in-app only. The "claimed differentiators" are goals, not achievements.
- Multi-factor authentication for doctors is future scope. It is not part of the prototype.
- Digisahayam: a different state and setting. Do not claim the same outcomes. Its figures are [VERIFY] and must not be copied into docs or slides until checked against the paper.
- Telemedicine Practice Guidelines: reference only, not a compliance claim.
- DPDP Rules 2025: get legal advice before any real deployment.
- Common Review Mission: the date is [VERIFY]. Do not reuse the bracketed citation numbers (for example [4], [13]), because they point to sources we do not hold.
- The original source files are kept outside this repo. This file is the only research source for the docs.
