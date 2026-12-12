export const AI_DRAFT_DISCLAIMER =
  'DRAFT (Simulated) — AI assistant intake summary for doctor review only. Not clinical advice.'

export const BANNED_AI_OUTPUT_PATTERN =
  /\b(diagnosis|diagnose|diagnosing|prescribe|prescribing|prescription|dosage|dose|triage|safe to wait|low priority|routine|consistent with)\b/i

export interface AiObservationInput {
  id: string
  observationType: string
  valueJson: Record<string, unknown>
  clientCreatedAt: string
}

export interface AiDraftInput {
  consultationId: string
  patientAgeYears: number
  patientSex: string
  chiefComplaintSummary: string
  observations: AiObservationInput[]
}

export interface AiDraftOutput {
  adapterName: string
  isDraft: true
  isSimulated: true
  disclaimer: string
  structuredSummary: string
  missingInfo: string[]
  warningFlags: string[]
  sourceObservationIds: string[]
}

export interface AiProvider {
  readonly name: string
  generateDraft(input: AiDraftInput): AiDraftOutput
}

export function assertNoBannedAiPhrases(output: AiDraftOutput): void {
  const combined = [
    output.disclaimer,
    output.structuredSummary,
    ...output.missingInfo,
    ...output.warningFlags,
  ].join('\n')

  const match = BANNED_AI_OUTPUT_PATTERN.exec(combined)
  if (match) {
    throw new Error(`Prohibited clinical phrase detected in AI draft output: "${match[0]}"`)
  }
}
