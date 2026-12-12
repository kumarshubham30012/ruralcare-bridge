import { Router, type Request, type Response } from 'express'
import type { PrismaClient } from '../generated/prisma/client.js'
import type { createAuthMiddleware } from '../middleware/auth.js'
import { getAuthUserOrThrow, serializeConsultation } from './phase4Access.js'
import {
  getTodayUtcDateString,
  serializeFollowUp,
  serializeReferral,
} from './phase6Access.js'

export interface WorkerOperationsRouterDeps {
  prisma: PrismaClient
  authMiddleware: ReturnType<typeof createAuthMiddleware>
}

export function createWorkerOperationsRouter({
  prisma,
  authMiddleware,
}: WorkerOperationsRouterDeps): Router {
  const router = Router()

  router.get(
    '/operations',
    authMiddleware.requireAuth,
    authMiddleware.requireApprovedWorker,
    async (req: Request, res: Response) => {
      const authUser = getAuthUserOrThrow(req)
      if (!authUser.facilityId) {
        res.status(403).json({
          error: { code: 'FACILITY_REQUIRED', message: 'Health worker must be assigned to a facility' },
        })
        return
      }

      const todayUtc = getTodayUtcDateString()

      const [pendingConsultations, scheduledFollowUps, referralsAwaitingFeedback] =
        await Promise.all([
          prisma.consultationRequest.findMany({
            where: {
              patient: { facilityId: authUser.facilityId },
              status: { in: ['awaiting_doctor_review', 'in_consultation'] },
            },
            include: {
              patient: {
                select: { id: true, patientCode: true, fullName: true, villageLocality: true },
              },
              observations: {
                orderBy: [{ clientCreatedAt: 'desc' }],
              },
            },
            orderBy: { serverReceivedAt: 'desc' },
            take: 50,
          }),
          prisma.followUp.findMany({
            where: {
              patient: { facilityId: authUser.facilityId },
              status: 'scheduled',
            },
            include: {
              patient: {
                select: { id: true, patientCode: true, fullName: true, villageLocality: true },
              },
            },
            orderBy: { scheduledDate: 'asc' },
            take: 100,
          }),
          prisma.referral.findMany({
            where: {
              patient: { facilityId: authUser.facilityId },
              status: 'feedback_pending',
            },
            include: {
              patient: {
                select: { id: true, patientCode: true, fullName: true, villageLocality: true },
              },
              statusHistory: {
                include: { changedByUser: { select: { id: true, displayName: true, role: true } } },
                orderBy: { changedAtServer: 'asc' },
              },
            },
            orderBy: { updatedAtServer: 'desc' },
            take: 50,
          }),
        ])

      // Missed follow-ups are computed when listed, not stored in DB
      const missedFollowUps = scheduledFollowUps
        .map((f) => serializeFollowUp(f, todayUtc))
        .filter((f) => f.computedStatus === 'missed')

      res.status(200).json({
        pendingConsultations: pendingConsultations.map(serializeConsultation),
        missedFollowUps,
        referralsAwaitingFeedback: referralsAwaitingFeedback.map((r) =>
          serializeReferral(r, authUser.role),
        ),
        counts: {
          pendingConsultations: pendingConsultations.length,
          missedFollowUps: missedFollowUps.length,
          referralsAwaitingFeedback: referralsAwaitingFeedback.length,
        },
      })
    },
  )

  return router
}
