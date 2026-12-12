import {
  AI_DRAFT_DISCLAIMER,
  assertNoBannedAiPhrases,
  BANNED_AI_OUTPUT_PATTERN,
  type AiDraftInput,
  type AiDraftOutput,
  type AiObservationInput,
  type AiProvider,
} from './provider.js'

const BANNED_GLOBAL = new RegExp(BANNED_AI_OUTPUT_PATTERN.source, 'gi')

function sanitizeEchoedText(raw: string): string {
  return raw.replace(BANNED_GLOBAL, '[redacted-term]').replace(/\s+/g, ' ').trim()
}

function formatObservationLine(obs: AiObservationInput): string {
  const v = obs.valueJson
  switch (obs.observationType) {
    case 'blood_pressure':
      return `Blood pressure recorded: ${String(v.systolic ?? '')}/${String(v.diastolic ?? '')} ${String(v.unit ?? 'mmHg')}`
    case 'temperature_c':
      return `Temperature recorded: ${String(v.celsius ?? '')} ${String(v.unit ?? 'C')}`
    case 'spo2_pct':
      return `SpO2 recorded: ${String(v.percent ?? '')}${String(v.unit ?? '%')}`
    case 'heart_rate_bpm':
      return `Pulse recorded: ${String(v.bpm ?? '')} ${String(v.unit ?? 'bpm')}`
    case 'resp_rate':
      return `Respiratory rate recorded: ${String(v.breathsPerMinute ?? '')} ${String(v.unit ?? 'breaths/min')}`
    case 'blood_glucose_mgdl':
      return `Blood glucose recorded: ${String(v.mgdl ?? '')} ${String(v.unit ?? 'mg/dL')}`
    case 'symptoms': {
      const tags = Array.isArray(v.tags) ? v.tags.map((t) => sanitizeEchoedText(String(t))) : []
      const duration = v.durationDays !== undefined ? `, duration ${String(v.durationDays)} day(s)` : ''
      const notes = v.notes ? `, note: ${sanitizeEchoedText(String(v.notes))}` : ''
      return `Symptoms recorded: ${tags.join(', ') || 'none'}${duration}${notes}`
    }
    default:
      return `Observation (${obs.observationType}) recorded`
  }
}

export class DeterministicMockAiProvider implements AiProvider {
  readonly name = 'deterministic-mock-v1'

  generateDraft(input: AiDraftInput): AiDraftOutput {
    const typesPresent = new Set(input.observations.map((o) => o.observationType))

    // Rule-based missing-field detection
    const missingInfo: string[] = []
    if (!typesPresent.has('temperature_c')) {
      missingInfo.push('Temperature not recorded')
    }
    if (!typesPresent.has('blood_pressure')) {
      missingInfo.push('Blood pressure not recorded')
    }
    if (!typesPresent.has('spo2_pct')) {
      missingInfo.push('SpO2 reading not recorded')
    }
    if (!typesPresent.has('heart_rate_bpm')) {
      missingInfo.push('Pulse rate not recorded')
    }

    const symptomObs = input.observations.filter((o) => o.observationType === 'symptoms')
    if (symptomObs.length === 0) {
      missingInfo.push('Structured symptom tags not recorded')
    } else {
      const hasDuration = symptomObs.some((o) => o.valueJson.durationDays !== undefined)
      if (!hasDuration) {
        missingInfo.push('Symptom duration in days missing')
      }
    }

    // Rule-based clinician attention flags (never diagnostic or urgency verdicts)
    const warningFlags: string[] = []
    const lowerComplaint = input.chiefComplaintSummary.toLowerCase()
    if (
      lowerComplaint.includes('chest pain') ||
      lowerComplaint.includes('breath') ||
      lowerComplaint.includes('unconscious')
    ) {
      warningFlags.push('Chief complaint contains red-flag keyword — flagged for doctor attention')
    }

    for (const obs of input.observations) {
      if (obs.observationType === 'spo2_pct') {
        const pct = Number(obs.valueJson.percent)
        if (!Number.isNaN(pct) && pct < 92) {
          warningFlags.push('Recorded SpO2 below 92% — flagged for doctor attention')
        }
      }
      if (obs.observationType === 'temperature_c') {
        const celsius = Number(obs.valueJson.celsius)
        if (!Number.isNaN(celsius) && celsius >= 38.5) {
          warningFlags.push('Recorded temperature >= 38.5 C — flagged for doctor attention')
        }
      }
      if (obs.observationType === 'symptoms') {
        const notes = String(obs.valueJson.notes ?? '').toLowerCase()
        if (notes.includes('chest pain') || notes.includes('shortness of breath')) {
          warningFlags.push('Symptom notes mention warning keyword — flagged for doctor attention')
        }
      }
    }

    const sortedObs = [...input.observations].sort((a, b) => a.id.localeCompare(b.id))
    const lines: string[] = [
      'DRAFT (Simulated) — Structured Intake Summary:',
      `- Patient profile: Age ${input.patientAgeYears}, Sex ${input.patientSex}`,
      `- Reported complaint: ${sanitizeEchoedText(input.chiefComplaintSummary)}`,
    ]

    if (sortedObs.length === 0) {
      lines.push('- Recorded observations: None')
    } else {
      for (const obs of sortedObs) {
        lines.push(`- ${formatObservationLine(obs)}`)
      }
    }

    const output: AiDraftOutput = {
      adapterName: this.name,
      isDraft: true,
      isSimulated: true,
      disclaimer: AI_DRAFT_DISCLAIMER,
      structuredSummary: lines.join('\n'),
      missingInfo,
      warningFlags,
      sourceObservationIds: sortedObs.map((o) => o.id),
    }

    assertNoBannedAiPhrases(output)
    return output
  }
}

export const defaultAiProvider: AiProvider = new DeterministicMockAiProvider()
