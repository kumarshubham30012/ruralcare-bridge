import { z } from 'zod'

export const referralFacilityTypeEnum = z.enum(['CHC', 'District_Hospital', 'PHC', 'Emergency'])

export const referralStatusEnum = z.enum([
  'created',
  'awaiting_acceptance',
  'accepted',
  'appointment_scheduled',
  'patient_attended',
  'feedback_pending',
  'feedback_received',
  'closed',
])

export const createReferralSchema = z
  .object({
    id: z.string().uuid().optional(),
    consultationRequestId: z.string().uuid(),
    targetFacilityType: referralFacilityTypeEnum,
    targetFacilityName: z.string().trim().min(2).max(150),
    reasonCategory: z.string().trim().min(2).max(80),
    clinicalSummary: z.string().trim().min(15).max(3000),
    deviceId: z.string().trim().min(1).max(80).default('doctor-web'),
    clientCreatedAt: z.string().datetime().optional(),
  })
  .strict()

export const transitionReferralSchema = z
  .object({
    toStatus: referralStatusEnum,
    note: z.string().trim().max(500).optional(),
    appointmentDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'appointmentDate must be YYYY-MM-DD')
      .optional(),
    feedbackNotes: z.string().trim().min(3).max(3000).optional(),
  })
  .strict()

export const listReferralsQuerySchema = z
  .object({
    patientId: z.string().uuid().optional(),
    status: referralStatusEnum.optional(),
  })
  .strict()

export const createFollowUpSchema = z
  .object({
    id: z.string().uuid().optional(),
    consultationRequestId: z.string().uuid(),
    scheduledDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'scheduledDate must be YYYY-MM-DD'),
    instructions: z.string().trim().min(3).max(2000),
    deviceId: z.string().trim().min(1).max(80).default('doctor-web'),
    clientCreatedAt: z.string().datetime().optional(),
  })
  .strict()

export const listFollowUpsQuerySchema = z
  .object({
    patientId: z.string().uuid().optional(),
    filter: z.enum(['all', 'upcoming', 'missed', 'completed']).optional(),
  })
  .strict()

export const listNotificationsQuerySchema = z
  .object({
    unreadOnly: z.enum(['true', 'false']).optional(),
  })
  .strict()

export const markNotificationReadSchema = z
  .object({
    isRead: z.boolean().default(true),
  })
  .strict()
