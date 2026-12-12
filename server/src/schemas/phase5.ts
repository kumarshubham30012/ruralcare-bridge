import { z } from 'zod'

export const consultationStatusEnum = z.enum([
  'awaiting_doctor_review',
  'in_consultation',
  'completed',
  'referred',
  'cancelled',
])

export const consultationModeEnum = z.enum(['video', 'audio', 'text', 'asynchronous'])

export const doctorAvailabilityEnum = z.enum(['available', 'busy', 'offline'])

export const simulatedSessionStatusEnum = z.enum([
  'not_started',
  'simulated_connected',
  'simulated_on_hold',
  'simulated_ended',
])

export const doctorQueueQuerySchema = z
  .object({
    status: consultationStatusEnum.optional(),
  })
  .strict()

export const updateAvailabilitySchema = z
  .object({
    availabilityStatus: doctorAvailabilityEnum,
  })
  .strict()

export const acceptConsultationSchema = z
  .object({
    selectedMode: consultationModeEnum.optional(),
  })
  .strict()

export const rejectConsultationSchema = z
  .object({
    reason: z.string().trim().min(3).max(300),
  })
  .strict()

export const selectConsultationModeSchema = z
  .object({
    selectedMode: consultationModeEnum,
  })
  .strict()

export const updateSessionStatusSchema = z
  .object({
    simulatedSessionStatus: simulatedSessionStatusEnum,
    consultationStatus: z.enum(['in_consultation', 'completed']).optional(),
  })
  .strict()

export const createDoctorMessageSchema = z
  .object({
    id: z.string().uuid(),
    messageText: z.string().trim().min(1).max(1000),
    clientCreatedAt: z.string().datetime(),
  })
  .strict()

export const doctorNoteSchema = z
  .object({
    assessmentNotes: z.string().trim().min(3).max(4000),
    adviceAndPrescription: z.string().trim().max(4000).default(''),
    finalizeConsultation: z.boolean().default(false),
  })
  .strict()

export const demoMedicationItemSchema = z
  .object({
    medicationName: z.string().trim().min(1).max(120),
    strengthText: z.string().trim().max(80).default(''),
    instructionsText: z.string().trim().min(1).max(200),
    durationText: z.string().trim().max(80).default(''),
  })
  .strict()

export const demoPrescriptionSchema = z
  .object({
    medications: z.array(demoMedicationItemSchema).min(1).max(20),
    generalAdvice: z.string().trim().max(2000).default(''),
  })
  .strict()

export type DemoMedicationItem = z.infer<typeof demoMedicationItemSchema>
