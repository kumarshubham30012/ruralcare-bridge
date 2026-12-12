import crypto from 'node:crypto'
import { Router, type Request, type Response } from 'express'
import type { Prisma, PrismaClient, ReferralStatus } from '../generated/prisma/client.js'
import type { createAuthMiddleware } from '../middleware/auth.js'
import {
  adminAuditLogsQuerySchema,
  adminCreateFacilitySchema,
  adminListUsersQuerySchema,
  adminUpdateUserStatusSchema,
  adminVerifyDoctorSchema,
  adminVerifyWorkerSchema,
} from '../schemas/phase7.js'
import { recordAuditLog } from '../services/audit.js'
import { getAuthUserOrThrow, isValidUuid } from './phase4Access.js'
import { computeFollowUpStatus, getTodayUtcDateString } from './phase6Access.js'

const DEMO_VERIFICATION_DISCLAIMER = 'Demo verification, not an official credential check'

const ALL_REFERRAL_STATUSES: readonly ReferralStatus[] = [
  'created',
  'awaiting_acceptance',
  'accepted',
  'appointment_scheduled',
  'patient_attended',
  'feedback_pending',
  'feedback_received',
  'closed',
]

export interface AdminRouterDeps {
  prisma: PrismaClient
  authMiddleware: ReturnType<typeof createAuthMiddleware>
}

export function createAdminRouter({ prisma, authMiddleware }: AdminRouterDeps): Router {
  const router = Router()

  // Server-enforced RBAC: strictly admin only on every endpoint
  router.use(authMiddleware.requireAuth, authMiddleware.requireRole(['admin']))

  router.get('/users', async (req: Request, res: Response) => {
    const parsed = adminListUsersQuerySchema.safeParse(req.query)
    if (!parsed.success) {
      res.status(400).json({
        error: { code: 'INVALID_QUERY', message: 'Invalid user filter query' },
      })
      return
    }

    const users = await prisma.user.findMany({
      where: {
        ...(parsed.data.role ? { role: parsed.data.role } : {}),
        ...(parsed.data.approvalStatus ? { approvalStatus: parsed.data.approvalStatus } : {}),
      },
      select: {
        id: true,
        username: true,
        role: true,
        approvalStatus: true,
        displayName: true,
        facilityId: true,
        isActive: true,
        createdAt: true,
        facility: {
          select: { id: true, name: true, facilityType: true, locality: true },
        },
        doctorProfile: {
          select: {
            fullName: true,
            qualification: true,
            registrationNumber: true,
            registrationCouncil: true,
            verificationStatus: true,
            isDemoCredential: true,
            reviewedAt: true,
            reviewNotes: true,
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { username: 'asc' }],
      take: 200,
    })

    res.status(200).json({
      disclaimer: DEMO_VERIFICATION_DISCLAIMER,
      users: users.map((u) => ({
        ...u,
        createdAt: u.createdAt.toISOString(),
        doctorProfile: u.doctorProfile
          ? {
              ...u.doctorProfile,
              reviewedAt: u.doctorProfile.reviewedAt?.toISOString() ?? null,
            }
          : null,
      })),
    })
  })

  // Demo verification, not an official credential check
  router.patch('/doctors/:userId/verify', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const doctorUserId = String(req.params.userId)
    if (!isValidUuid(doctorUserId)) {
      res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid user ID' } })
      return
    }

    const parsed = adminVerifyDoctorSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_INPUT',
          message: 'Valid doctor demo verification decision is required',
          details: parsed.error.flatten().fieldErrors,
        },
      })
      return
    }

    const existing = await prisma.doctorProfile.findUnique({
      where: { userId: doctorUserId },
    })
    if (!existing) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Doctor profile not found' } })
      return
    }

    const approvalStatus = parsed.data.decision === 'verified' ? 'approved' : 'rejected'

    await prisma.$transaction(async (tx) => {
      await tx.doctorProfile.update({
        where: { userId: doctorUserId },
        data: {
          verificationStatus: parsed.data.decision,
          reviewedByAdminId: authUser.id,
          reviewedAt: new Date(),
          reviewNotes: parsed.data.reviewNotes ?? DEMO_VERIFICATION_DISCLAIMER,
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
      actorUserId: authUser.id,
      actorRole: authUser.role,
      action: 'DOCTOR_DEMO_VERIFICATION_UPDATED',
      targetType: 'doctor_profile',
      targetId: doctorUserId,
      metadata: {
        decision: parsed.data.decision,
        demoOnly: true,
      },
    })

    res.status(200).json({
      userId: doctorUserId,
      verificationStatus: parsed.data.decision,
      approvalStatus,
      disclaimer: DEMO_VERIFICATION_DISCLAIMER,
    })
  })

  router.patch('/workers/:userId/verify', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const workerUserId = String(req.params.userId)
    if (!isValidUuid(workerUserId)) {
      res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid user ID' } })
      return
    }

    const parsed = adminVerifyWorkerSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_INPUT',
          message: 'Valid worker approval decision is required',
          details: parsed.error.flatten().fieldErrors,
        },
      })
      return
    }

    const worker = await prisma.user.findUnique({ where: { id: workerUserId } })
    if (!worker || worker.role !== 'health_worker') {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Health worker not found' } })
      return
    }

    if (parsed.data.facilityId) {
      const facility = await prisma.facility.findUnique({
        where: { id: parsed.data.facilityId },
      })
      if (!facility) {
        res.status(400).json({
          error: { code: 'INVALID_FACILITY', message: 'Referenced facility does not exist' },
        })
        return
      }
    }

    const nextFacilityId = parsed.data.facilityId ?? worker.facilityId

    const updated = await prisma.user.update({
      where: { id: workerUserId },
      data: {
        approvalStatus: parsed.data.decision,
        ...(parsed.data.facilityId ? { facilityId: parsed.data.facilityId } : {}),
        revision: { increment: 1 },
      },
      select: {
        id: true,
        approvalStatus: true,
        facilityId: true,
      },
    })

    await recordAuditLog(prisma, {
      actorUserId: authUser.id,
      actorRole: authUser.role,
      action: 'WORKER_APPROVAL_UPDATED',
      targetType: 'user',
      targetId: workerUserId,
      metadata: {
        decision: parsed.data.decision,
        hasFacility: Boolean(nextFacilityId),
      },
    })

    res.status(200).json({
      userId: updated.id,
      approvalStatus: updated.approvalStatus,
      facilityId: updated.facilityId,
      disclaimer: DEMO_VERIFICATION_DISCLAIMER,
    })
  })

  router.patch('/users/:userId/status', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const targetUserId = String(req.params.userId)
    if (!isValidUuid(targetUserId)) {
      res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid user ID' } })
      return
    }

    const parsed = adminUpdateUserStatusSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_INPUT',
          message: 'isActive boolean is required',
          details: parsed.error.flatten().fieldErrors,
        },
      })
      return
    }

    if (targetUserId === authUser.id && !parsed.data.isActive) {
      res.status(400).json({
        error: {
          code: 'CANNOT_SUSPEND_SELF',
          message: 'Admin cannot suspend their own active account',
        },
      })
      return
    }

    const existing = await prisma.user.findUnique({ where: { id: targetUserId } })
    if (!existing) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'User not found' } })
      return
    }

    const updated = await prisma.user.update({
      where: { id: targetUserId },
      data: {
        isActive: parsed.data.isActive,
        revision: { increment: 1 },
      },
      select: { id: true, isActive: true },
    })

    await recordAuditLog(prisma, {
      actorUserId: authUser.id,
      actorRole: authUser.role,
      action: parsed.data.isActive ? 'USER_ACCOUNT_REACTIVATED' : 'USER_ACCOUNT_SUSPENDED',
      targetType: 'user',
      targetId: updated.id,
      metadata: {
        isActive: updated.isActive,
      },
    })

    res.status(200).json({ userId: updated.id, isActive: updated.isActive })
  })

  router.get('/facilities', async (_req: Request, res: Response) => {
    const facilities = await prisma.facility.findMany({
      include: {
        _count: {
          select: { users: true, patients: true },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { name: 'asc' }],
      take: 100,
    })

    res.status(200).json({
      facilities: facilities.map((f) => ({
        id: f.id,
        name: f.name,
        facilityType: f.facilityType,
        locality: f.locality,
        isDemo: f.isDemo,
        createdAt: f.createdAt.toISOString(),
        userCount: f._count.users,
        patientCount: f._count.patients,
      })),
    })
  })

  router.post('/facilities', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const parsed = adminCreateFacilitySchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_FACILITY_INPUT',
          message: 'Invalid facility registration payload',
          details: parsed.error.flatten().fieldErrors,
        },
      })
      return
    }

    const facilityId = parsed.data.id ?? crypto.randomUUID()
    const created = await prisma.facility.create({
      data: {
        id: facilityId,
        name: parsed.data.name,
        facilityType: parsed.data.facilityType,
        locality: parsed.data.locality,
        isDemo: true,
      },
    })

    await recordAuditLog(prisma, {
      actorUserId: authUser.id,
      actorRole: authUser.role,
      action: 'FACILITY_CREATED',
      targetType: 'facility',
      targetId: created.id,
      metadata: {
        facilityId: created.id,
        isDemo: created.isDemo,
      },
    })

    res.status(201).json({
      facility: {
        id: created.id,
        name: created.name,
        facilityType: created.facilityType,
        locality: created.locality,
        isDemo: created.isDemo,
        createdAt: created.createdAt.toISOString(),
        userCount: 0,
        patientCount: 0,
      },
    })
  })

  router.get('/monitoring', async (_req: Request, res: Response) => {
    const todayUtc = getTodayUtcDateString()

    const [consultGroups, referralGroups, followUps] = await Promise.all([
      prisma.consultationRequest.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      prisma.referral.groupBy({
        by: ['status'],
        _count: { _all: true },
      }),
      prisma.followUp.findMany({
        select: { status: true, scheduledDate: true },
      }),
    ])

    const consultMap = new Map(consultGroups.map((g) => [g.status, g._count._all]))
    const awaitingDoctorReview = consultMap.get('awaiting_doctor_review') ?? 0
    const inConsultation = consultMap.get('in_consultation') ?? 0
    const completedConsults = consultMap.get('completed') ?? 0
    const referredConsults = consultMap.get('referred') ?? 0
    const cancelledConsults = consultMap.get('cancelled') ?? 0

    const referralMap = new Map(referralGroups.map((g) => [g.status, g._count._all]))
    const referralsByStatus = Object.fromEntries(
      ALL_REFERRAL_STATUSES.map((st) => [st, referralMap.get(st) ?? 0]),
    ) as Record<ReferralStatus, number>

    let scheduledUpcoming = 0
    let missedComputed = 0
    let completedFollowUps = 0
    for (const fu of followUps) {
      const computed = computeFollowUpStatus(fu, todayUtc)
      if (computed === 'missed') missedComputed += 1
      else if (computed === 'completed') completedFollowUps += 1
      else if (computed === 'scheduled') scheduledUpcoming += 1
    }

    res.status(200).json({
      consultations: {
        pending: awaitingDoctorReview + inConsultation,
        awaitingDoctorReview,
        inConsultation,
        completed: completedConsults,
        referred: referredConsults,
        cancelled: cancelledConsults,
        total:
          awaitingDoctorReview +
          inConsultation +
          completedConsults +
          referredConsults +
          cancelledConsults,
      },
      referralsByStatus,
      followUps: {
        scheduledUpcoming,
        missedComputed,
        completed: completedFollowUps,
        total: followUps.length,
      },
    })
  })

  // Audit log viewer: IDs, actors, actions, and timestamps only (no medical text)
  router.get('/audit-logs', async (req: Request, res: Response) => {
    const parsed = adminAuditLogsQuerySchema.safeParse(req.query)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_QUERY',
          message: 'Invalid audit log filter query',
          details: parsed.error.flatten().fieldErrors,
        },
      })
      return
    }

    const { actorUserId, action, from, to } = parsed.data
    const createdAtFilter: Prisma.DateTimeFilter = {}
    if (from) {
      createdAtFilter.gte = new Date(`${from}T00:00:00.000Z`)
    }
    if (to) {
      createdAtFilter.lte = new Date(`${to}T23:59:59.999Z`)
    }

    const logs = await prisma.auditLog.findMany({
      where: {
        ...(actorUserId ? { actorUserId } : {}),
        ...(action ? { action: { contains: action, mode: 'insensitive' } } : {}),
        ...(from || to ? { createdAt: createdAtFilter } : {}),
      },
      select: {
        id: true,
        actorUserId: true,
        actorRole: true,
        action: true,
        targetType: true,
        targetId: true,
        createdAt: true,
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
    })

    res.status(200).json({
      auditLogs: logs.map((entry) => ({
        id: entry.id.toString(),
        actorUserId: entry.actorUserId,
        actorRole: entry.actorRole,
        action: entry.action,
        targetType: entry.targetType,
        targetId: entry.targetId,
        createdAt: entry.createdAt.toISOString(),
      })),
    })
  })

  return router
}
