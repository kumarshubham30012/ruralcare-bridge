import { Router, type Request, type Response } from 'express'
import type { Prisma, PrismaClient } from '../generated/prisma/client.js'
import type { createAuthMiddleware } from '../middleware/auth.js'
import { createObservationSchema } from '../schemas/phase4.js'
import { recordAuditLog } from '../services/audit.js'
import {
  getAuthUserOrThrow,
  isValidUuid,
  resolveAuthorizedPatient,
  sendPatientScopeError,
  serializeObservation,
} from './phase4Access.js'

export interface ObservationsRouterDeps {
  prisma: PrismaClient
  authMiddleware: ReturnType<typeof createAuthMiddleware>
}

export function createObservationsRouter({
  prisma,
  authMiddleware,
}: ObservationsRouterDeps): Router {
  const router = Router()

  router.post(
    '/',
    authMiddleware.requireAuth,
    authMiddleware.requirePatientOrApprovedWorker,
    async (req: Request, res: Response) => {
      const authUser = getAuthUserOrThrow(req)
      const parsed = createObservationSchema.safeParse(req.body)
      if (!parsed.success) {
        res.status(400).json({
          error: {
            code: 'INVALID_OBSERVATION_INPUT',
            message: 'Invalid observation payload',
            details: parsed.error.flatten().fieldErrors,
          },
        })
        return
      }

      const data = parsed.data
      const access = await resolveAuthorizedPatient(prisma, authUser, data.patientId)
      if ('errorStatus' in access) {
        sendPatientScopeError(res, access)
        return
      }

      const consultation = await prisma.consultationRequest.findUnique({
        where: { id: data.consultationRequestId },
      })
      if (!consultation || consultation.patientId !== data.patientId) {
        res.status(400).json({
          error: {
            code: 'INVALID_CONSULTATION_REF',
            message: 'Consultation request not found for this patient',
          },
        })
        return
      }

      if (data.supersedesObservationId) {
        const prior = await prisma.clinicalObservation.findUnique({
          where: { id: data.supersedesObservationId },
        })
        if (
          !prior ||
          prior.patientId !== data.patientId ||
          prior.observationType !== data.observationType
        ) {
          res.status(400).json({
            error: {
              code: 'INVALID_SUPERSEDES_TARGET',
              message:
                'supersedesObservationId must reference an observation for the same patient and observationType',
            },
          })
          return
        }
      }

      const existing = await prisma.clinicalObservation.findUnique({ where: { id: data.id } })
      if (existing) {
        res.status(409).json({
          error: {
            code: 'OBSERVATION_ID_EXISTS',
            message: 'Observation ID already exists; observations are insert-only',
          },
        })
        return
      }

      // Insert-only: no clinical thresholds applied
      const created = await prisma.clinicalObservation.create({
        data: {
          id: data.id,
          patientId: data.patientId,
          consultationRequestId: data.consultationRequestId,
          observationType: data.observationType,
          valueJson: data.value as Prisma.InputJsonValue,
          createdBy: authUser.id,
          deviceId: data.deviceId,
          supersedesObservationId: data.supersedesObservationId ?? null,
          revision: 1,
          clientCreatedAt: new Date(data.clientCreatedAt),
        },
      })

      await recordAuditLog(prisma, {
        actorUserId: authUser.id,
        actorRole: authUser.role,
        action: 'OBSERVATION_RECORDED',
        targetType: 'clinical_observation',
        targetId: created.id,
        metadata: {
          observationId: created.id,
          patientId: created.patientId,
          consultationRequestId: created.consultationRequestId,
          isCorrection: Boolean(created.supersedesObservationId),
        },
      })

      res.status(201).json({ observation: serializeObservation(created) })
    },
  )

  router.get(
    '/',
    authMiddleware.requireAuth,
    authMiddleware.requirePatientOrApprovedWorker,
    async (req: Request, res: Response) => {
      const authUser = getAuthUserOrThrow(req)
      const patientId = typeof req.query.patientId === 'string' ? req.query.patientId : ''
      const consultationRequestId =
        typeof req.query.consultationRequestId === 'string'
          ? req.query.consultationRequestId
          : undefined

      if (consultationRequestId && !isValidUuid(consultationRequestId)) {
        res.status(400).json({
          error: { code: 'INVALID_ID', message: 'Invalid consultationRequestId' },
        })
        return
      }

      const access = await resolveAuthorizedPatient(prisma, authUser, patientId)
      if ('errorStatus' in access) {
        sendPatientScopeError(res, access)
        return
      }

      const observations = await prisma.clinicalObservation.findMany({
        where: {
          patientId: access.patient.id,
          ...(consultationRequestId ? { consultationRequestId } : {}),
        },
        orderBy: [{ clientCreatedAt: 'desc' }, { serverReceivedAt: 'desc' }],
      })

      await recordAuditLog(prisma, {
        actorUserId: authUser.id,
        actorRole: authUser.role,
        action: 'OBSERVATIONS_ACCESSED',
        targetType: 'patient',
        targetId: access.patient.id,
        metadata: {
          patientId: access.patient.id,
          count: observations.length,
        },
      })

      res.status(200).json({ observations: observations.map(serializeObservation) })
    },
  )

  return router
}
