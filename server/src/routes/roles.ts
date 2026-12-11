import { Router, type Request, type Response } from 'express'
import { z } from 'zod'
import type { PrismaClient } from '../generated/prisma/client.js'
import type { createAuthMiddleware } from '../middleware/auth.js'
import { recordAuditLog } from '../services/audit.js'

const verifyDoctorSchema = z
  .object({
    decision: z.enum(['verified', 'rejected']),
    reviewNotes: z.string().trim().max(300).optional(),
  })
  .strict()

export interface RolesRouterDeps {
  prisma: PrismaClient
  authMiddleware: ReturnType<typeof createAuthMiddleware>
}

export function createRolesRouter({ prisma, authMiddleware }: RolesRouterDeps): Router {
  const router = Router()

  router.get(
    '/patient/access',
    authMiddleware.requireAuth,
    authMiddleware.requireRole(['patient']),
    (req: Request, res: Response) => {
      res.status(200).json({ ok: true, role: req.authUser?.role })
    },
  )

  router.get(
    '/worker/access',
    authMiddleware.requireAuth,
    authMiddleware.requireRole(['health_worker']),
    authMiddleware.requireApprovedWorker,
    (req: Request, res: Response) => {
      res.status(200).json({ ok: true, role: req.authUser?.role })
    },
  )

  router.get(
    '/doctor/access',
    authMiddleware.requireAuth,
    authMiddleware.requireRole(['doctor']),
    authMiddleware.requireApprovedDoctor,
    (req: Request, res: Response) => {
      res.status(200).json({
        ok: true,
        role: req.authUser?.role,
        verificationNote: 'Demo verification, not an official credential check',
      })
    },
  )

  router.get(
    '/admin/access',
    authMiddleware.requireAuth,
    authMiddleware.requireRole(['admin']),
    (req: Request, res: Response) => {
      res.status(200).json({ ok: true, role: req.authUser?.role })
    },
  )

  // Demo verification, not an official credential check
  router.get(
    '/admin/doctors',
    authMiddleware.requireAuth,
    authMiddleware.requireRole(['admin']),
    async (_req: Request, res: Response) => {
      const doctors = await prisma.doctorProfile.findMany({
        include: {
          user: {
            select: {
              id: true,
              username: true,
              displayName: true,
              approvalStatus: true,
            },
          },
        },
        orderBy: { fullName: 'asc' },
      })

      res.status(200).json({
        disclaimer: 'Demo verification, not an official credential check',
        doctors,
      })
    },
  )

  // Demo verification, not an official credential check
  router.patch(
    '/admin/doctors/:userId/verify',
    authMiddleware.requireAuth,
    authMiddleware.requireRole(['admin']),
    async (req: Request, res: Response) => {
      const parsed = verifyDoctorSchema.safeParse(req.body)
      if (!parsed.success) {
        res.status(400).json({
          error: { code: 'INVALID_INPUT', message: 'Valid verification decision is required' },
        })
        return
      }

      const doctorUserId = String(req.params.userId)
      const existing = await prisma.doctorProfile.findUnique({
        where: { userId: doctorUserId },
      })
      if (!existing) {
        res.status(404).json({
          error: { code: 'NOT_FOUND', message: 'Doctor profile not found' },
        })
        return
      }

      const approvalStatus = parsed.data.decision === 'verified' ? 'approved' : 'rejected'

      await prisma.$transaction(async (tx) => {
        await tx.doctorProfile.update({
          where: { userId: doctorUserId },
          data: {
            verificationStatus: parsed.data.decision,
            reviewedByAdminId: req.authUser?.id ?? null,
            reviewedAt: new Date(),
            reviewNotes:
              parsed.data.reviewNotes ?? 'Demo verification, not an official credential check',
          },
        })

        await tx.user.update({
          where: { id: doctorUserId },
          data: {
            approvalStatus,
            revision: { increment: 1 },
          },
        })
      })

      await recordAuditLog(prisma, {
        actorUserId: req.authUser?.id ?? null,
        actorRole: req.authUser?.role ?? null,
        action: 'DOCTOR_DEMO_VERIFICATION_UPDATED',
        targetType: 'doctor_profile',
        targetId: doctorUserId,
        metadata: {
          decision: parsed.data.decision,
          demoOnly: true,
        },
      })

      res.status(200).json({
        status: 'ok',
        userId: doctorUserId,
        verificationStatus: parsed.data.decision,
        disclaimer: 'Demo verification, not an official credential check',
      })
    },
  )

  return router
}
