import crypto from 'node:crypto'
import { Router, type Request, type Response } from 'express'
import type { PrismaClient } from '../generated/prisma/client.js'
import type { createAuthMiddleware } from '../middleware/auth.js'
import { createFollowUpSchema, listFollowUpsQuerySchema } from '../schemas/phase6.js'
import { recordAuditLog } from '../services/audit.js'
import { createInAppNotifications } from '../services/notifications.js'
import { getAuthUserOrThrow, isValidUuid } from './phase4Access.js'
import {
  buildCareScopeWhere,
  checkCareRoleAccess,
  getTodayUtcDateString,
  isScopedEntityAccessible,
  serializeFollowUp,
} from './phase6Access.js'

export interface FollowUpsRouterDeps {
  prisma: PrismaClient
  authMiddleware: ReturnType<typeof createAuthMiddleware>
}

export function createFollowUpsRouter({ prisma, authMiddleware }: FollowUpsRouterDeps): Router {
  const router = Router()

  router.post(
    '/',
    authMiddleware.requireAuth,
    authMiddleware.requireApprovedDoctor,
    async (req: Request, res: Response) => {
      const authUser = getAuthUserOrThrow(req)
      const parsed = createFollowUpSchema.safeParse(req.body)
      if (!parsed.success) {
        res.status(400).json({
          error: {
            code: 'INVALID_FOLLOW_UP_INPUT',
            message: 'Invalid follow-up payload',
            details: parsed.error.flatten().fieldErrors,
          },
        })
        return
      }

      const data = parsed.data
      const consultation = await prisma.consultationRequest.findUnique({
        where: { id: data.consultationRequestId },
        include: {
          patient: {
            select: {
              id: true,
              linkedUserId: true,
              patientCode: true,
              fullName: true,
              villageLocality: true,
            },
          },
        },
      })

      if (!consultation) {
        res.status(404).json({
          error: { code: 'NOT_FOUND', message: 'Consultation request not found' },
        })
        return
      }

      if (consultation.assignedDoctorId !== authUser.id) {
        res.status(403).json({
          error: {
            code: 'FORBIDDEN',
            message: 'Only the assigned doctor may schedule a follow-up',
          },
        })
        return
      }

      if (consultation.status === 'awaiting_doctor_review' || consultation.status === 'cancelled') {
        res.status(409).json({
          error: {
            code: 'INVALID_CONSULTATION_STATE',
            message: 'Consultation must be accepted before scheduling a follow-up',
          },
        })
        return
      }

      const followUpId = data.id ?? crypto.randomUUID()
      const clientTime = data.clientCreatedAt ? new Date(data.clientCreatedAt) : new Date()

      const created = await prisma.$transaction(async (tx) => {
        const followUp = await tx.followUp.create({
          data: {
            id: followUpId,
            consultationRequestId: consultation.id,
            patientId: consultation.patientId,
            createdBy: authUser.id,
            scheduledDate: new Date(`${data.scheduledDate}T00:00:00Z`),
            instructions: data.instructions,
            status: 'scheduled',
            deviceId: data.deviceId,
            clientCreatedAt: clientTime,
          },
          include: {
            patient: {
              select: { id: true, patientCode: true, fullName: true, villageLocality: true },
            },
          },
        })

        await createInAppNotifications(tx, {
          recipientUserIds: [consultation.patient.linkedUserId, consultation.createdBy],
          excludeUserId: authUser.id,
          eventType: 'FOLLOW_UP_SCHEDULED',
          title: 'Follow-up scheduled',
          plainMessage: `A follow-up visit has been scheduled for ${data.scheduledDate}.`,
          entityType: 'follow_up',
          entityId: followUp.id,
        })

        return followUp
      })

      await recordAuditLog(prisma, {
        actorUserId: authUser.id,
        actorRole: authUser.role,
        action: 'FOLLOW_UP_SCHEDULED',
        targetType: 'follow_up',
        targetId: created.id,
        metadata: {
          followUpId: created.id,
          consultationRequestId: created.consultationRequestId,
          patientId: created.patientId,
          scheduledDate: data.scheduledDate,
        },
      })

      res.status(201).json({ followUp: serializeFollowUp(created) })
    },
  )

  router.get('/', authMiddleware.requireAuth, async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const access = checkCareRoleAccess(authUser)
    if ('errorStatus' in access) {
      res.status(access.errorStatus).json({ error: { code: access.code, message: access.message } })
      return
    }

    const parsed = listFollowUpsQuerySchema.safeParse(req.query)
    if (!parsed.success) {
      res.status(400).json({
        error: { code: 'INVALID_QUERY', message: 'Invalid follow-up query parameters' },
      })
      return
    }

    if (parsed.data.patientId && authUser.role === 'patient') {
      const targetPatient = await prisma.patient.findUnique({
        where: { id: parsed.data.patientId },
        select: { linkedUserId: true },
      })
      if (!targetPatient || targetPatient.linkedUserId !== authUser.id) {
        res.status(403).json({
          error: { code: 'FORBIDDEN', message: 'Access restricted to your own follow-ups' },
        })
        return
      }
    }

    const rows = await prisma.followUp.findMany({
      where: buildCareScopeWhere(authUser, parsed.data.patientId),
      include: {
        patient: {
          select: { id: true, patientCode: true, fullName: true, villageLocality: true },
        },
      },
      orderBy: [{ scheduledDate: 'asc' }, { serverReceivedAt: 'desc' }],
      take: 100,
    })

    // Missed status is computed when listed, never written into DB
    const todayUtc = getTodayUtcDateString()
    const serialized = rows.map((row) => serializeFollowUp(row, todayUtc))
    const filter = parsed.data.filter ?? 'all'
    const filtered =
      filter === 'all'
        ? serialized
        : filter === 'upcoming'
          ? serialized.filter((f) => f.computedStatus === 'scheduled')
          : filter === 'missed'
            ? serialized.filter((f) => f.computedStatus === 'missed')
            : serialized.filter((f) => f.computedStatus === 'completed')

    res.status(200).json({ followUps: filtered })
  })

  router.patch('/:id/complete', authMiddleware.requireAuth, async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    if (authUser.role !== 'doctor' && authUser.role !== 'health_worker') {
      res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'Only clinicians or health workers may complete follow-ups' },
      })
      return
    }

    const access = checkCareRoleAccess(authUser)
    if ('errorStatus' in access) {
      res.status(access.errorStatus).json({ error: { code: access.code, message: access.message } })
      return
    }

    const followUpId = String(req.params.id)
    if (!isValidUuid(followUpId)) {
      res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid follow-up ID' } })
      return
    }

    const existing = await prisma.followUp.findUnique({
      where: { id: followUpId },
      include: {
        patient: {
          select: {
            id: true,
            linkedUserId: true,
            facilityId: true,
            patientCode: true,
            fullName: true,
            villageLocality: true,
          },
        },
        consultationRequest: { select: { assignedDoctorId: true, createdBy: true } },
      },
    })

    if (!existing) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Follow-up not found' } })
      return
    }

    if (!isScopedEntityAccessible(authUser, existing)) {
      res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'You do not have access to this follow-up' },
      })
      return
    }

    if (existing.status === 'completed') {
      res.status(409).json({
        error: { code: 'ALREADY_COMPLETED', message: 'Follow-up is already completed' },
      })
      return
    }

    const updated = await prisma.$transaction(async (tx) => {
      const saved = await tx.followUp.update({
        where: { id: existing.id },
        data: { status: 'completed', revision: { increment: 1 } },
        include: {
          patient: {
            select: { id: true, patientCode: true, fullName: true, villageLocality: true },
          },
        },
      })

      await createInAppNotifications(tx, {
        recipientUserIds: [
          existing.patient.linkedUserId,
          existing.consultationRequest.createdBy,
          existing.createdBy,
        ],
        excludeUserId: authUser.id,
        eventType: 'FOLLOW_UP_COMPLETED',
        title: 'Follow-up completed',
        plainMessage: `Follow-up scheduled for ${existing.scheduledDate.toISOString().slice(0, 10)} was marked completed.`,
        entityType: 'follow_up',
        entityId: existing.id,
      })

      return saved
    })

    await recordAuditLog(prisma, {
      actorUserId: authUser.id,
      actorRole: authUser.role,
      action: 'FOLLOW_UP_COMPLETED',
      targetType: 'follow_up',
      targetId: updated.id,
      metadata: {
        followUpId: updated.id,
        patientId: updated.patientId,
      },
    })

    res.status(200).json({ followUp: serializeFollowUp(updated) })
  })

  return router
}
