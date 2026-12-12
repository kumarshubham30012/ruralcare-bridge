import { z } from 'zod'

export const adminVerifyDoctorSchema = z
  .object({
    decision: z.enum(['verified', 'rejected']),
    reviewNotes: z.string().trim().max(300).optional(),
  })
  .strict()

export const adminVerifyWorkerSchema = z
  .object({
    decision: z.enum(['approved', 'rejected']),
    facilityId: z.string().uuid().optional(),
  })
  .strict()

export const adminUpdateUserStatusSchema = z
  .object({
    isActive: z.boolean(),
  })
  .strict()

export const adminCreateFacilitySchema = z
  .object({
    id: z.string().uuid().optional(),
    name: z.string().trim().min(2).max(120),
    facilityType: z.string().trim().min(2).max(80),
    locality: z.string().trim().min(2).max(120),
  })
  .strict()

export const adminListUsersQuerySchema = z
  .object({
    role: z.enum(['patient', 'health_worker', 'doctor', 'admin']).optional(),
    approvalStatus: z.enum(['pending', 'approved', 'rejected']).optional(),
  })
  .strict()

export const adminAuditLogsQuerySchema = z
  .object({
    actorUserId: z.string().uuid().optional(),
    action: z.string().trim().min(1).max(80).optional(),
    from: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'from must be YYYY-MM-DD')
      .optional(),
    to: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'to must be YYYY-MM-DD')
      .optional(),
  })
  .strict()
