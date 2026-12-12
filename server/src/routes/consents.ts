import { Router, type Request, type Response } from 'express'
import type { PrismaClient } from '../generated/prisma/client.js'
import type { createAuthMiddleware } from '../middleware/auth.js'
import { createConsentSchema } from '../schemas/phase4.js'
import { recordAuditLog } from '../services/audit.js'
import {
  getAuthUserOrThrow,
  resolveAuthorizedPatient,
  sendPatientScopeError,
  serializeConsent,
} from './phase4Access.js'

export interface ConsentsRouterDeps {
  prisma: PrismaClient
  authMiddleware: ReturnType<typeof createAuthMiddleware>
}

export function createConsentsRouter({ prisma, authMiddleware }: ConsentsRouterDeps): Router {
  const router = Router()

  router.post(
    '/',
    authMiddleware.requireAuth,
    authMiddleware.requirePatientOrApprovedWorker,
    async (req: Request, res: Response) => {
      const authUser = getAuthUserOrThrow(req)
      const parsed = createConsentSchema.safeParse(req.body)
      if (!parsed.success) {
        res.status(400).json({
          error: {
            code: 'INVALID_CONSENT_INPUT',
            message: 'Invalid consent payload',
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

      const existing = await prisma.consentRecord.findUnique({ where: { id: data.id } })
      if (existing) {
        res.status(409).json({
          error: { code: 'CONSENT_ID_EXISTS', message: 'Consent ID already exists' },
        })
        return
      }

      const created = await prisma.consentRecord.create({
        data: {
          id: data.id,
          patientId: data.patientId,
          consentVersion: data.consentVersion,
          consentGiven: data.consentGiven,
          assistedByUserId: authUser.role === 'health_worker' ? authUser.id : null,
          noticeLanguage: data.noticeLanguage,
          createdBy: authUser.id,
          deviceId: data.deviceId,
          revision: 1,
          clientCreatedAt: new Date(data.clientCreatedAt),
        },
      })

      await recordAuditLog(prisma, {
        actorUserId: authUser.id,
        actorRole: authUser.role,
        action: data.consentGiven ? 'CONSENT_RECORDED' : 'CONSENT_WITHDRAWN',
        targetType: 'consent_record',
        targetId: created.id,
        metadata: {
          consentId: created.id,
          patientId: created.patientId,
          consentGiven: created.consentGiven,
        },
      })

      res.status(201).json({ consent: serializeConsent(created) })
    },
  )

  router.get(
    '/',
    authMiddleware.requireAuth,
    authMiddleware.requirePatientOrApprovedWorker,
    async (req: Request, res: Response) => {
      const authUser = getAuthUserOrThrow(req)
      const patientId = typeof req.query.patientId === 'string' ? req.query.patientId : ''
      const access = await resolveAuthorizedPatient(prisma, authUser, patientId)
      if ('errorStatus' in access) {
        sendPatientScopeError(res, access)
        return
      }

      const consents = await prisma.consentRecord.findMany({
        where: { patientId: access.patient.id },
        orderBy: [{ clientCreatedAt: 'desc' }, { serverReceivedAt: 'desc' }],
      })

      res.status(200).json({ consents: consents.map(serializeConsent) })
    },
  )

  return router
}
