import crypto from 'node:crypto'
import { Router, type Request, type Response } from 'express'
import type { PrismaClient } from '../generated/prisma/client.js'
import type { createAuthMiddleware } from '../middleware/auth.js'
import {
  createReferralSchema,
  listReferralsQuerySchema,
  transitionReferralSchema,
} from '../schemas/phase6.js'
import { recordAuditLog } from '../services/audit.js'
import { createInAppNotifications } from '../services/notifications.js'
import {
  canRolePerformReferralTransition,
  isValidReferralTransition,
} from '../services/referralStateMachine.js'
import { getAuthUserOrThrow, isValidUuid } from './phase4Access.js'
import {
  buildCareScopeWhere,
  checkCareRoleAccess,
  isScopedEntityAccessible,
  serializeReferral,
} from './phase6Access.js'

export interface ReferralsRouterDeps {
  prisma: PrismaClient
  authMiddleware: ReturnType<typeof createAuthMiddleware>
}

export function createReferralsRouter({ prisma, authMiddleware }: ReferralsRouterDeps): Router {
  const router = Router()

  router.post(
    '/',
    authMiddleware.requireAuth,
    authMiddleware.requireApprovedDoctor,
    async (req: Request, res: Response) => {
      const authUser = getAuthUserOrThrow(req)
      const parsed = createReferralSchema.safeParse(req.body)
      if (!parsed.success) {
        res.status(400).json({
          error: {
            code: 'INVALID_REFERRAL_INPUT',
            message: 'Invalid referral payload',
            details: parsed.error.flatten().fieldErrors,
          },
        })
        return
      }

      const data = parsed.data
      const consultation = await prisma.consultationRequest.findUnique({
        where: { id: data.consultationRequestId },
        include: {
          patient: { select: { id: true, linkedUserId: true, patientCode: true, fullName: true, villageLocality: true } },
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
            message: 'Only the assigned doctor may create a referral for this consultation',
          },
        })
        return
      }

      if (consultation.status === 'awaiting_doctor_review' || consultation.status === 'cancelled') {
        res.status(409).json({
          error: {
            code: 'INVALID_CONSULTATION_STATE',
            message: 'Consultation must be accepted before creating a referral',
          },
        })
        return
      }

      const referralId = data.id ?? crypto.randomUUID()
      const clientTime = data.clientCreatedAt ? new Date(data.clientCreatedAt) : new Date()

      const created = await prisma.$transaction(async (tx) => {
        // Initial state is always 'created'; never closed on creation
        const referral = await tx.referral.create({
          data: {
            id: referralId,
            consultationRequestId: consultation.id,
            patientId: consultation.patientId,
            createdBy: authUser.id,
            targetFacilityType: data.targetFacilityType,
            targetFacilityName: data.targetFacilityName,
            reasonCategory: data.reasonCategory,
            clinicalSummary: data.clinicalSummary,
            status: 'created',
            deviceId: data.deviceId,
            clientCreatedAt: clientTime,
          },
        })

        await tx.referralStatusHistory.create({
          data: {
            id: crypto.randomUUID(),
            referralId: referral.id,
            fromStatus: null,
            toStatus: 'created',
            changedByUserId: authUser.id,
            changedByRole: authUser.role,
            note: 'Referral created by doctor',
          },
        })

        if (consultation.status === 'in_consultation' || consultation.status === 'completed') {
          await tx.consultationRequest.update({
            where: { id: consultation.id },
            data: { status: 'referred', revision: { increment: 1 } },
          })
        }

        await createInAppNotifications(tx, {
          recipientUserIds: [consultation.patient.linkedUserId, consultation.createdBy],
          excludeUserId: authUser.id,
          eventType: 'REFERRAL_CREATED',
          title: 'New referral created',
          plainMessage: `A referral to ${data.targetFacilityName} has been created and is waiting to be sent.`,
          entityType: 'referral',
          entityId: referral.id,
        })

        return tx.referral.findUniqueOrThrow({
          where: { id: referral.id },
          include: {
            patient: {
              select: { id: true, patientCode: true, fullName: true, villageLocality: true },
            },
            statusHistory: {
              include: { changedByUser: { select: { id: true, displayName: true, role: true } } },
              orderBy: { changedAtServer: 'asc' },
            },
          },
        })
      })

      await recordAuditLog(prisma, {
        actorUserId: authUser.id,
        actorRole: authUser.role,
        action: 'REFERRAL_CREATED',
        targetType: 'referral',
        targetId: created.id,
        metadata: {
          referralId: created.id,
          consultationRequestId: created.consultationRequestId,
          patientId: created.patientId,
          targetFacilityType: created.targetFacilityType,
          status: created.status,
        },
      })

      res.status(201).json({ referral: serializeReferral(created, authUser.role) })
    },
  )

  router.get('/', authMiddleware.requireAuth, async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const access = checkCareRoleAccess(authUser)
    if ('errorStatus' in access) {
      res.status(access.errorStatus).json({ error: { code: access.code, message: access.message } })
      return
    }

    const parsed = listReferralsQuerySchema.safeParse(req.query)
    if (!parsed.success) {
      res.status(400).json({
        error: { code: 'INVALID_QUERY', message: 'Invalid referral query parameters' },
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
          error: { code: 'FORBIDDEN', message: 'Access restricted to your own referrals' },
        })
        return
      }
    }

    const referrals = await prisma.referral.findMany({
      where: {
        ...buildCareScopeWhere(authUser, parsed.data.patientId),
        ...(parsed.data.status ? { status: parsed.data.status } : {}),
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
      orderBy: { serverReceivedAt: 'desc' },
      take: 50,
    })

    res.status(200).json({
      referrals: referrals.map((r) => serializeReferral(r, authUser.role)),
    })
  })

  router.get('/:id', authMiddleware.requireAuth, async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const access = checkCareRoleAccess(authUser)
    if ('errorStatus' in access) {
      res.status(access.errorStatus).json({ error: { code: access.code, message: access.message } })
      return
    }

    const referralId = String(req.params.id)
    if (!isValidUuid(referralId)) {
      res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid referral ID' } })
      return
    }

    const referral = await prisma.referral.findUnique({
      where: { id: referralId },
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
        consultationRequest: { select: { assignedDoctorId: true } },
        statusHistory: {
          include: { changedByUser: { select: { id: true, displayName: true, role: true } } },
          orderBy: { changedAtServer: 'asc' },
        },
      },
    })

    if (!referral) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Referral not found' } })
      return
    }

    if (!isScopedEntityAccessible(authUser, referral)) {
      res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'You do not have access to this referral' },
      })
      return
    }

    res.status(200).json({ referral: serializeReferral(referral, authUser.role) })
  })

  router.patch('/:id/transition', authMiddleware.requireAuth, async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const access = checkCareRoleAccess(authUser)
    if ('errorStatus' in access) {
      res.status(access.errorStatus).json({ error: { code: access.code, message: access.message } })
      return
    }

    const referralId = String(req.params.id)
    if (!isValidUuid(referralId)) {
      res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid referral ID' } })
      return
    }

    const parsed = transitionReferralSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_TRANSITION_INPUT',
          message: 'Invalid referral transition payload',
          details: parsed.error.flatten().fieldErrors,
        },
      })
      return
    }

    const existing = await prisma.referral.findUnique({
      where: { id: referralId },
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
        consultationRequest: {
          select: { assignedDoctorId: true, createdBy: true },
        },
      },
    })

    if (!existing) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Referral not found' } })
      return
    }

    if (!isScopedEntityAccessible(authUser, existing)) {
      res.status(403).json({
        error: { code: 'FORBIDDEN', message: 'You do not have access to this referral' },
      })
      return
    }

    const { toStatus, note, appointmentDate, feedbackNotes } = parsed.data

    if (!isValidReferralTransition(existing.status, toStatus)) {
      res.status(422).json({
        error: {
          code: 'INVALID_REFERRAL_TRANSITION',
          message: `Transition from ${existing.status} to ${toStatus} is not allowed`,
        },
      })
      return
    }

    if (!canRolePerformReferralTransition(authUser.role, toStatus)) {
      res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: `Role ${authUser.role} is not permitted to transition referral to ${toStatus}`,
        },
      })
      return
    }

    if (toStatus === 'appointment_scheduled' && !appointmentDate) {
      res.status(400).json({
        error: {
          code: 'APPOINTMENT_DATE_REQUIRED',
          message: 'appointmentDate (YYYY-MM-DD) is required when scheduling appointment',
        },
      })
      return
    }

    if (toStatus === 'feedback_received' && !feedbackNotes) {
      res.status(400).json({
        error: {
          code: 'FEEDBACK_NOTES_REQUIRED',
          message: 'feedbackNotes is required when marking feedback_received',
        },
      })
      return
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.referral.update({
        where: { id: existing.id },
        data: {
          status: toStatus,
          ...(appointmentDate ? { appointmentDate: new Date(`${appointmentDate}T00:00:00Z`) } : {}),
          ...(feedbackNotes ? { feedbackNotes } : {}),
          revision: { increment: 1 },
        },
      })

      await tx.referralStatusHistory.create({
        data: {
          id: crypto.randomUUID(),
          referralId: existing.id,
          fromStatus: existing.status,
          toStatus,
          changedByUserId: authUser.id,
          changedByRole: authUser.role,
          note: note ?? null,
        },
      })

      await createInAppNotifications(tx, {
        recipientUserIds: [
          existing.patient.linkedUserId,
          existing.consultationRequest.createdBy,
          existing.consultationRequest.assignedDoctorId,
          existing.createdBy,
        ],
        excludeUserId: authUser.id,
        eventType: 'REFERRAL_STATUS_CHANGED',
        title: `Referral updated: ${toStatus.replace(/_/g, ' ')}`,
        plainMessage: `Referral to ${existing.targetFacilityName} moved from ${existing.status.replace(/_/g, ' ')} to ${toStatus.replace(/_/g, ' ')}.`,
        entityType: 'referral',
        entityId: existing.id,
      })

      return tx.referral.findUniqueOrThrow({
        where: { id: existing.id },
        include: {
          patient: {
            select: { id: true, patientCode: true, fullName: true, villageLocality: true },
          },
          statusHistory: {
            include: { changedByUser: { select: { id: true, displayName: true, role: true } } },
            orderBy: { changedAtServer: 'asc' },
          },
        },
      })
    })

    await recordAuditLog(prisma, {
      actorUserId: authUser.id,
      actorRole: authUser.role,
      action: 'REFERRAL_STATUS_CHANGED',
      targetType: 'referral',
      targetId: updated.id,
      metadata: {
        referralId: updated.id,
        fromStatus: existing.status,
        toStatus,
      },
    })

    res.status(200).json({ referral: serializeReferral(updated, authUser.role) })
  })

  return router
}
