import { z } from 'zod'

export const MAX_SIMULATED_ATTACHMENTS_BYTES = 1024

export const createPatientSchema = z
  .object({
    id: z.string().uuid(),
    fullName: z.string().trim().min(2).max(100),
    ageYears: z.number().int().min(0).max(120),
    sex: z.enum(['female', 'male', 'other', 'prefer_not_to_say']),
    villageLocality: z.string().trim().min(2).max(120),
    phoneNumber: z.string().trim().min(4).max(25).optional(),
    preferredLanguage: z.enum(['en', 'hi']).default('en'),
    deviceId: z.string().trim().min(1).max(80),
    clientCreatedAt: z.string().datetime(),
  })
  .strict()

export const patientSearchQuerySchema = z
  .object({
    q: z.string().trim().max(80).optional(),
  })
  .strict()

export const createConsentSchema = z
  .object({
    id: z.string().uuid(),
    patientId: z.string().uuid(),
    consentVersion: z.string().trim().min(1).max(40),
    consentGiven: z.boolean(),
    noticeLanguage: z.enum(['en', 'hi']).default('en'),
    deviceId: z.string().trim().min(1).max(80),
    clientCreatedAt: z.string().datetime(),
  })
  .strict()

export const observationPayloadSchema = z.discriminatedUnion('observationType', [
  z
    .object({
      observationType: z.literal('blood_pressure'),
      value: z
        .object({
          systolic: z.number().int().min(20).max(350),
          diastolic: z.number().int().min(10).max(250),
          unit: z.literal('mmHg').default('mmHg'),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      observationType: z.literal('temperature_c'),
      value: z
        .object({
          celsius: z.number().min(25).max(46),
          unit: z.literal('C').default('C'),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      observationType: z.literal('spo2_pct'),
      value: z
        .object({
          percent: z.number().int().min(30).max(100),
          unit: z.literal('%').default('%'),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      observationType: z.literal('heart_rate_bpm'),
      value: z
        .object({
          bpm: z.number().int().min(20).max(300),
          unit: z.literal('bpm').default('bpm'),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      observationType: z.literal('resp_rate'),
      value: z
        .object({
          breathsPerMinute: z.number().int().min(4).max(80),
          unit: z.literal('breaths/min').default('breaths/min'),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      observationType: z.literal('blood_glucose_mgdl'),
      value: z
        .object({
          mgdl: z.number().min(10).max(1200),
          unit: z.literal('mg/dL').default('mg/dL'),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      observationType: z.literal('symptoms'),
      value: z
        .object({
          tags: z.array(z.string().trim().min(1).max(40)).max(15),
          durationDays: z.number().int().min(0).max(3650).optional(),
          notes: z.string().trim().max(500).optional(),
        })
        .strict(),
    })
    .strict(),
])

export const createObservationSchema = z
  .object({
    id: z.string().uuid(),
    patientId: z.string().uuid(),
    consultationRequestId: z.string().uuid(),
    supersedesObservationId: z.string().uuid().optional(),
    deviceId: z.string().trim().min(1).max(80),
    clientCreatedAt: z.string().datetime(),
  })
  .and(observationPayloadSchema)

export const simulatedAttachmentSchema = z
  .object({
    filename: z.string().trim().min(1).max(120),
    type: z.string().trim().min(1).max(60),
    size: z.number().int().min(0).max(10_485_760),
    simulated: z.literal(true),
  })
  .strict()

export const simulatedAttachmentsArraySchema = z
  .array(simulatedAttachmentSchema)
  .max(5)
  .refine(
    (items) => Buffer.byteLength(JSON.stringify(items), 'utf8') <= MAX_SIMULATED_ATTACHMENTS_BYTES,
    `simulatedAttachments metadata must not exceed ${MAX_SIMULATED_ATTACHMENTS_BYTES} bytes`,
  )

export const initialObservationInputSchema = z
  .object({
    id: z.string().uuid(),
  })
  .and(observationPayloadSchema)

export const createConsultationSchema = z
  .object({
    id: z.string().uuid(),
    patientId: z.string().uuid(),
    consentId: z.string().uuid(),
    chiefComplaintSummary: z.string().trim().min(3).max(500),
    emergencyFlag: z.boolean().default(false),
    clientNetworkHint: z.enum(['offline', 'slow', 'good']).optional(),
    simulatedAttachments: simulatedAttachmentsArraySchema.default([]),
    initialObservations: z.array(initialObservationInputSchema).max(10).default([]),
    deviceId: z.string().trim().min(1).max(80),
    clientCreatedAt: z.string().datetime(),
  })
  .strict()

export type CreatePatientInput = z.infer<typeof createPatientSchema>
export type CreateConsentInput = z.infer<typeof createConsentSchema>
export type CreateObservationInput = z.infer<typeof createObservationSchema>
export type CreateConsultationInput = z.infer<typeof createConsultationSchema>
export type SimulatedAttachmentMeta = z.infer<typeof simulatedAttachmentSchema>
