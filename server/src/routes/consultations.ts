import crypto from 'node:crypto'
import { Router, type Request, type Response } from 'express'
import type { Prisma, PrismaClient } from '../generated/prisma/client.js'
import type { createAuthMiddleware } from '../middleware/auth.js'
import { createConsultationSchema } from '../schemas/phase4.js'
import { recordAuditLog } from '../services/audit.js'
import {
  getAuthUserOrThrow,
  resolveAuthorizedPatient,
  sendPatientScopeError,
  serializeConsultation,
} from './phase4Access.js'

export interface ConsultationsRouterDeps {
  prisma: PrismaClient
  authMiddleware: ReturnType<typeof createAuthMiddleware>
}

function hashConsultationPayload(payload: {
  patientId: string
  consentId: string
  chiefComplaintSummary: string
  emergencyFlag: boolean
  clientNetworkHint?: string
  simulatedAttachments: unknown[]
  initialObservations: unknown[]
}): string {
  return crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex')
}

export function createConsultationsRouter({
  prisma,
  authMiddleware,
}: ConsultationsRouterDeps): Router {
  const router = Router()

  router.post(
    '/',
    authMiddleware.requireAuth,
    authMiddleware.requirePatientOrApprovedWorker,
    async (req: Request, res: Response) => {
      const authUser = getAuthUserOrThrow(req)
      const parsed = createConsultationSchema.safeParse(req.body)
      if (!parsed.success) {
        res.status(400).json({
          error: {
            code: 'INVALID_CONSULTATION_INPUT',
            message: 'Invalid consultation request payload',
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

      const requestHash = hashConsultationPayload({
        patientId: data.patientId,
        consentId: data.consentId,
        chiefComplaintSummary: data.chiefComplaintSummary,
        emergencyFlag: data.emergencyFlag,
        clientNetworkHint: data.clientNetworkHint,
        simulatedAttachments: data.simulatedAttachments,
        initialObservations: data.initialObservations,
      })

      // Idempotency check: same consultation id returns existing unchanged (or 409 on payload mismatch) without creating a second sync_events row
      const existingConsultation = await prisma.consultationRequest.findUnique({
        where: { id: data.id },
        include: {
          patient: {
            select: { id: true, patientCode: true, fullName: true, villageLocality: true },
          },
          observations: { orderBy: { clientCreatedAt: 'desc' } },
        },
      })

      if (existingConsultation) {
        const existingScope = await resolveAuthorizedPatient(
          prisma,
          authUser,
          existingConsultation.patientId,
        )
        if ('errorStatus' in existingScope) {
          res.status(403).json({
            error: {
              code: 'FORBIDDEN',
              message: 'Consultation ID belongs to an inaccessible patient record',
            },
          })
          return
        }

        const existingSyncEvent = await prisma.syncEvent.findUnique({
          where: { idempotencyKey: data.id },
        })

        if (existingSyncEvent && existingSyncEvent.requestHash !== requestHash) {
          res.status(409).json({
            error: {
              code: 'IDEMPOTENCY_CONFLICT',
              message:
                'Consultation ID already exists with a different payload; existing record preserved unchanged',
            },
            consultation: serializeConsultation(existingConsultation),
          })
          return
        }

        res.status(200).json({
          idempotentReplay: true,
          consultation: serializeConsultation(existingConsultation),
        })
        return
      }

      // Consent check: referenced consent must belong to same patient and latest consent must be given (not withdrawn)
      const consent = await prisma.consentRecord.findUnique({ where: { id: data.consentId } })
      if (!consent || consent.patientId !== data.patientId || !consent.consentGiven) {
        res.status(422).json({
          error: {
            code: 'CONSENT_REQUIRED',
            message: 'A valid consent record belonging to this patient is required',
          },
        })
        return
      }

      const latestConsent = await prisma.consentRecord.findFirst({
        where: { patientId: data.patientId },
        orderBy: [{ clientCreatedAt: 'desc' }, { serverReceivedAt: 'desc' }],
      })

      if (!latestConsent || !latestConsent.consentGiven) {
        res.status(422).json({
          error: {
            code: 'CONSENT_WITHDRAWN',
            message: 'Latest patient consent is withdrawn or missing',
          },
        })
        return
      }

      const clientTime = new Date(data.clientCreatedAt)

      // Server never infers emergencies; emergencyWarningShown reflects worker/requester flag only
      const created = await prisma.$transaction(async (tx) => {
        const consult = await tx.consultationRequest.create({
          data: {
            id: data.id,
            patientId: data.patientId,
            consentId: data.consentId,
            createdBy: authUser.id,
            chiefComplaintSummary: data.chiefComplaintSummary,
            clientNetworkHint: data.clientNetworkHint ?? null,
            emergencyWarningShown: data.emergencyFlag,
            simulatedAttachmentsJson: data.simulatedAttachments as Prisma.InputJsonValue,
            deviceId: data.deviceId,
            revision: 1,
            clientCreatedAt: clientTime,
          },
        })

        for (const obs of data.initialObservations) {
          await tx.clinicalObservation.create({
            data: {
              id: obs.id,
              patientId: data.patientId,
              consultationRequestId: consult.id,
              observationType: obs.observationType,
              valueJson: obs.value as Prisma.InputJsonValue,
              createdBy: authUser.id,
              deviceId: data.deviceId,
              revision: 1,
              clientCreatedAt: clientTime,
            },
          })
        }

        await tx.syncEvent.create({
          data: {
            id: crypto.randomUUID(),
            actorUserId: authUser.id,
            idempotencyKey: data.id,
            entityType: 'consultation_request',
            entityId: consult.id,
            deviceId: data.deviceId,
            requestHash,
            responseStatus: 201,
            responseBodyJson: { consultationId: consult.id },
          },
        })

        return tx.consultationRequest.findUniqueOrThrow({
          where: { id: consult.id },
          include: {
            patient: {
              select: { id: true, patientCode: true, fullName: true, villageLocality: true },
            },
            observations: { orderBy: { clientCreatedAt: 'desc' } },
          },
        })
      })

      await recordAuditLog(prisma, {
        actorUserId: authUser.id,
        actorRole: authUser.role,
        action: 'CONSULTATION_CREATED',
        targetType: 'consultation_request',
        targetId: created.id,
        metadata: {
          consultationRequestId: created.id,
          patientId: created.patientId,
          consentId: created.consentId,
          emergencyFlag: created.emergencyWarningShown,
          observationCount: created.observations.length,
        },
      })

      res.status(201).json({
        idempotentReplay: false,
        consultation: serializeConsultation(created),
      })
    },
  )

  router.get(
    '/',
    authMiddleware.requireAuth,
    authMiddleware.requirePatientOrApprovedWorker,
    async (req: Request, res: Response) => {
      const authUser = getAuthUserOrThrow(req)
      const patientId = typeof req.query.patientId === 'string' ? req.query.patientId : undefined

      if (patientId !== undefined) {
        const access = await resolveAuthorizedPatient(prisma, authUser, patientId)
        if ('errorStatus' in access) {
          sendPatientScopeError(res, access)
          return
        }
      }

      const patientScope =
        authUser.role === 'patient'
          ? { linkedUserId: authUser.id }
          : { facilityId: authUser.facilityId }

      const consultations = await prisma.consultationRequest.findMany({
        where: {
          ...(patientId ? { patientId } : {}),
          patient: patientScope,
        },
        include: {
          patient: {
            select: { id: true, patientCode: true, fullName: true, villageLocality: true },
          },
          observations: {
            orderBy: [{ clientCreatedAt: 'desc' }, { serverReceivedAt: 'desc' }],
          },
        },
        orderBy: [{ serverReceivedAt: 'desc' }],
        take: 50,
      })

      res.status(200).json({
        consultations: consultations.map(serializeConsultation),
      })
    },
  )

  return router
}
