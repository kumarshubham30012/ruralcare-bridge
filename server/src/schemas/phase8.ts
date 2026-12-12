import { z } from 'zod'

export const approveAiDraftSchema = z
  .object({
    assessmentNotes: z.string().trim().min(3).max(4000),
    adviceAndPrescription: z.string().trim().max(4000).default(''),
    reviewNotes: z.string().trim().max(500).optional(),
    finalizeConsultation: z.boolean().default(false),
  })
  .strict()

export const rejectAiDraftSchema = z
  .object({
    reviewNotes: z.string().trim().min(3).max(500),
  })
  .strict()
