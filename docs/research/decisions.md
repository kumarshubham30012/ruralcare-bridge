# Project decisions

## 1. Target community
Chosen community: Nabha, Punjab
Reason: The MediLink/Nabha material documents unreliable connectivity and the need for offline-capable telemedicine, which matches this prototype's offline-first design.
Comparative evidence only (not our target): Bihar (17th Common Review Mission), the Digisahayam 2024 setting, and the Moray 2025 survey near Pune. Used for comparison, not claimed to describe Nabha.

## 2. Personas (research-based, not from interviews)

These are drawn from the four research sources. No interviews were conducted.

### Patient
- Who: adult in a rural area (age range: 18+, an assumption)
- Connectivity and devices: unreliable internet, basic smartphone skills
- Main frustration: far from qualified doctors, unsure how to use digital health services, privacy and technology anxiety
- Sources: CRM report, Moray 2025

### Health worker (ASHA / CHO / nurse)
- Who: frontline worker at a local facility
- Setting: patchy connectivity, limited doctor access
- Main frustration: unclear referral and follow-up process, limited training
- Sources: CRM report, Digisahayam 2024

### Doctor (Registered Medical Practitioner)
- Who: remote doctor handling many consultations
- Needs: complete structured history and vitals before the call, control over consultation mode, no unverified AI advice
- Main frustration: incomplete information from remote sites
- Sources: Digisahayam 2024, Telemedicine Practice Guidelines

## 3. Golden path (P0 scope)
- Worker login, patient registration, consent, symptoms and vitals.
- Save offline, sync later, doctor queue and review.
- Doctor picks the consultation mode, simulated session, notes, referral, follow-up.
- Patient and worker see status.
- Two conflicting readings are both preserved and flagged.
