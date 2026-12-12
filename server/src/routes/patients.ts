import { Router, type Request, type Response } from 'express'
import type { PrismaClient } from '../generated/prisma/client.js'
import type { createAuthMiddleware } from '../middleware/auth.js'
import { createPatientSchema, patientSearchQuerySchema } from '../schemas/phase4.js'
import { recordAuditLog } from '../services/audit.js'
import {
  getAuthUserOrThrow,
  resolveAuthorizedPatient,
  sendPatientScopeError,
  serializeConsent,
  serializePatient,
} from './phase4Access.js'

export interface PatientsRouterDeps {
  prisma: PrismaClient
  authMiddleware: ReturnType<typeof createAuthMiddleware>
}

export function createPatientsRouter({ prisma, authMiddleware }: PatientsRouterDeps): Router {
  const router = Router()

  router.post(
    '/',
    authMiddleware.requireAuth,
    authMiddleware.requirePatientOrApprovedWorker,
    async (req: Request, res: Response) => {
      const authUser = getAuthUserOrThrow(req)
      const parsed = createPatientSchema.safeParse(req.body)
      if (!parsed.success) {
        res.status(400).json({
          error: {
            code: 'INVALID_PATIENT_INPUT',
            message: 'Invalid patient registration payload',
            details: parsed.error.flatten().fieldErrors,
          },
        })
        return
      }

      const data = parsed.data

      if (authUser.role === 'patient') {
        const existingLinked = await prisma.patient.findFirst({
          where: { linkedUserId: authUser.id },
        })
        if (existingLinked) {
          res.status(409).json({
            error: {
              code: 'ALREADY_REGISTERED',
              message: 'Your account already has a linked patient profile',
            },
          })
          return
        }
      }

      const existingId = await prisma.patient.findUnique({ where: { id: data.id } })
      if (existingId) {
        res.status(409).json({
          error: {
            code: 'PATIENT_ID_EXISTS',
            message: 'Patient ID already exists and cannot be claimed',
          },
        })
        return
      }

      const patientCode = `NBH-${data.id.slice(0, 8).toUpperCase()}`
      const created = await prisma.patient.create({
        data: {
          id: data.id,
          linkedUserId: authUser.role === 'patient' ? authUser.id : null,
          patientCode,
          fullName: data.fullName,
          ageYears: data.ageYears,
          sex: data.sex,
          villageLocality: data.villageLocality,
          phoneNumber: data.phoneNumber ?? null,
          preferredLanguage: data.preferredLanguage,
          facilityId: authUser.facilityId,
          createdBy: authUser.id,
          deviceId: data.deviceId,
          revision: 1,
          clientCreatedAt: new Date(data.clientCreatedAt),
        },
      })

      await recordAuditLog(prisma, {
        actorUserId: authUser.id,
        actorRole: authUser.role,
        action: 'PATIENT_CREATED',
        targetType: 'patient',
        targetId: created.id,
        metadata: {
          patientId: created.id,
          facilityId: created.facilityId,
          assistedMode: authUser.role === 'health_worker',
        },
      })

      res.status(201).json({ patient: serializePatient(created) })
    },
  )

  router.get(
    '/',
    authMiddleware.requireAuth,
    authMiddleware.requirePatientOrApprovedWorker,
    async (req: Request, res: Response) => {
      const authUser = getAuthUserOrThrow(req)
      const queryParsed = patientSearchQuerySchema.safeParse(req.query)
      if (!queryParsed.success) {
        res.status(400).json({
          error: { code: 'INVALID_QUERY', message: 'Invalid search query' },
        })
        return
      }

      const q = queryParsed.data.q

      const searchFilter = q
        ? {
            OR: [
              { fullName: { contains: q, mode: 'insensitive' as const } },
              { patientCode: { contains: q, mode: 'insensitive' as const } },
              { villageLocality: { contains: q, mode: 'insensitive' as const } },
            ],
          }
        : {}

      const scopeFilter =
        authUser.role === 'patient'
          ? { linkedUserId: authUser.id }
          : { facilityId: authUser.facilityId }

      const patients = await prisma.patient.findMany({
        where: {
          ...scopeFilter,
          ...searchFilter,
        },
        orderBy: { serverReceivedAt: 'desc' },
        take: 50,
      })

      await recordAuditLog(prisma, {
        actorUserId: authUser.id,
        actorRole: authUser.role,
        action: 'PATIENT_SEARCHED',
        targetType: 'facility',
        targetId: authUser.facilityId,
        metadata: {
          resultCount: patients.length,
          hasQuery: Boolean(q),
        },
      })

      res.status(200).json({ patients: patients.map(serializePatient) })
    },
  )

  router.get(
    '/:id',
    authMiddleware.requireAuth,
    authMiddleware.requirePatientOrApprovedWorker,
    async (req: Request, res: Response) => {
      const authUser = getAuthUserOrThrow(req)
      const access = await resolveAuthorizedPatient(prisma, authUser, String(req.params.id))
      if ('errorStatus' in access) {
        sendPatientScopeError(res, access)
        return
      }

      const latestConsent = await prisma.consentRecord.findFirst({
        where: { patientId: access.patient.id },
        orderBy: [{ clientCreatedAt: 'desc' }, { serverReceivedAt: 'desc' }],
      })

      await recordAuditLog(prisma, {
        actorUserId: authUser.id,
        actorRole: authUser.role,
        action: 'PATIENT_ACCESSED',
        targetType: 'patient',
        targetId: access.patient.id,
        metadata: {
          patientId: access.patient.id,
          facilityId: access.patient.facilityId,
        },
      })

      res.status(200).json({
        patient: serializePatient(access.patient),
        latestConsent: latestConsent ? serializeConsent(latestConsent) : null,
      })
    },
  )

  return router
}
