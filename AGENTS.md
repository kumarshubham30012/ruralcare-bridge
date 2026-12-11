# RuralCare Bridge: agent rules
- Work one phase at a time. Stop and report after each phase.
- Inspect existing code before changing it. Never rewrite working files.
- Fictional data only. No real patient information, ever.
- Zero cost: no paid APIs, billing, hosting, SMS or video services.
- AI assists doctors only: no diagnosis, prescribing, dosage or triage.
  Every AI output is labelled Draft and stored separately from doctor-approved notes.
- Only verified doctors may finalize clinical decisions. Enforce roles on the server, never from frontend state.
- Never silently overwrite clinical observations. Preserve both versions and flag conflicts for review.
- No secrets in frontend code. Provide .env.example only.
- Do not claim a test passed, or compliance or clinical validation, unless it was actually run or verified.
- Simulated video and audio must be visibly labelled as simulated.
- Each report: files changed, commands run, real test results, open issues.
