import crypto from 'node:crypto'
import { Router, type Request, type Response } from 'express'
import type { AiDraft, ConsultationRequest, Prisma, PrismaClient } from '../generated/prisma/client.js'
import type { createAuthMiddleware } from '../middleware/auth.js'
import { defaultAiProvider } from '../ai/deterministicMockProvider.js'
import {
  acceptConsultationSchema,
  createDoctorMessageSchema,
  demoPrescriptionSchema,
  doctorNoteSchema,
  doctorQueueQuerySchema,
  rejectConsultationSchema,
  selectConsultationModeSchema,
  updateAvailabilitySchema,
  updateSessionStatusSchema,
} from '../schemas/phase5.js'
import { approveAiDraftSchema, rejectAiDraftSchema } from '../schemas/phase8.js'
import { recordAuditLog } from '../services/audit.js'
import { getAuthUserOrThrow, isValidUuid, serializeObservation } from './phase4Access.js'
import { getTodayUtcDateString, serializeFollowUp, serializeReferral } from './phase6Access.js'

const DEMO_PRESCRIPTION_LABEL =
  'DEMO — Fictional prototype prescription only. Not valid for dispensing.'
const SIMULATED_SESSION_LABEL = 'SIMULATED SESSION — NO LIVE MEDIA'

export interface DoctorRouterDeps {
  prisma: PrismaClient
  authMiddleware: ReturnType<typeof createAuthMiddleware>
}

async function loadConsultationForDoctor(
  prisma: PrismaClient,
  consultationId: string,
  doctorId: string,
  options: { requireAssignedToSelf?: boolean } = {},
): Promise<
  | { consultation: ConsultationRequest }
  | { errorStatus: 400 | 403 | 404 | 409; code: string; message: string }
> {
  if (!isValidUuid(consultationId)) {
    return { errorStatus: 400, code: 'INVALID_ID', message: 'Invalid consultation ID' }
  }

  const consultation = await prisma.consultationRequest.findUnique({
    where: { id: consultationId },
  })
  if (!consultation) {
    return { errorStatus: 404, code: 'NOT_FOUND', message: 'Consultation request not found' }
  }

  if (consultation.assignedDoctorId && consultation.assignedDoctorId !== doctorId) {
    return {
      errorStatus: 403,
      code: 'FORBIDDEN',
      message: 'Consultation is assigned to another doctor',
    }
  }

  if (
    consultation.status === 'cancelled' &&
    consultation.rejectedByDoctorId &&
    consultation.rejectedByDoctorId !== doctorId
  ) {
    return {
      errorStatus: 403,
      code: 'FORBIDDEN',
      message: 'Consultation was rejected by another doctor',
    }
  }

  if (options.requireAssignedToSelf && consultation.assignedDoctorId !== doctorId) {
    return {
      errorStatus: 409,
      code: 'ACCEPT_REQUIRED',
      message: 'Accept the consultation request before performing this action',
    }
  }

  return { consultation }
}

function serializeAiDraft(draft: AiDraft) {
  return {
    id: draft.id,
    consultationRequestId: draft.consultationRequestId,
    adapterName: draft.adapterName,
    status: draft.status,
    isDraft: draft.isDraft,
    isSimulated: draft.isSimulated,
    disclaimer: draft.disclaimer,
    structuredSummary: draft.structuredSummary,
    missingInfo: draft.missingInfoJson,
    warningFlags: draft.warningFlagsJson,
    sourceObservationIds: draft.sourceObservationIds,
    reviewedByDoctorId: draft.reviewedByDoctorId,
    reviewedAt: draft.reviewedAt?.toISOString() ?? null,
    reviewNotes: draft.reviewNotes,
    generatedAt: draft.generatedAt.toISOString(),
  }
}

function sendScopedError(
  res: Response,
  err: { errorStatus: 400 | 403 | 404 | 409; code: string; message: string },
): void {
  res.status(err.errorStatus).json({ error: { code: err.code, message: err.message } })
}

export function createDoctorRouter({ prisma, authMiddleware }: DoctorRouterDeps): Router {
  const router = Router()

  // Server-enforced RBAC + demo verification gate on all doctor routes
  router.use(authMiddleware.requireAuth, authMiddleware.requireApprovedDoctor)

  router.get('/availability', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const profile = await prisma.doctorProfile.findUnique({
      where: { userId: authUser.id },
      select: {
        userId: true,
        fullName: true,
        qualification: true,
        verificationStatus: true,
        availabilityStatus: true,
        availabilityUpdatedAt: true,
      },
    })

    if (!profile) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Doctor profile not found' } })
      return
    }

    res.status(200).json({
      availabilityStatus: profile.availabilityStatus,
      availabilityUpdatedAt: profile.availabilityUpdatedAt?.toISOString() ?? null,
      profile,
      verificationNote: 'Demo verification, not an official credential check',
    })
  })

  router.patch('/availability', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const parsed = updateAvailabilitySchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_AVAILABILITY_INPUT',
          message: 'Invalid availability status',
          details: parsed.error.flatten().fieldErrors,
        },
      })
      return
    }

    const updated = await prisma.doctorProfile.update({
      where: { userId: authUser.id },
      data: {
        availabilityStatus: parsed.data.availabilityStatus,
        availabilityUpdatedAt: new Date(),
      },
      select: {
        userId: true,
        availabilityStatus: true,
        availabilityUpdatedAt: true,
      },
    })

    await recordAuditLog(prisma, {
      actorUserId: authUser.id,
      actorRole: authUser.role,
      action: 'DOCTOR_AVAILABILITY_UPDATED',
      targetType: 'doctor_profile',
      targetId: authUser.id,
      metadata: {
        availabilityStatus: updated.availabilityStatus,
      },
    })

    res.status(200).json({
      availabilityStatus: updated.availabilityStatus,
      availabilityUpdatedAt: updated.availabilityUpdatedAt?.toISOString() ?? null,
    })
  })

  router.get('/queue', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const parsed = doctorQueueQuerySchema.safeParse(req.query)
    if (!parsed.success) {
      res.status(400).json({
        error: { code: 'INVALID_QUERY', message: 'Invalid queue filter' },
      })
      return
    }

    const statusFilter = parsed.data.status
    const whereClause: Prisma.ConsultationRequestWhereInput = statusFilter
      ? {
          status: statusFilter,
          ...(statusFilter === 'awaiting_doctor_review'
            ? {}
            : { OR: [{ assignedDoctorId: authUser.id }, { rejectedByDoctorId: authUser.id }] }),
        }
      : {
          OR: [
            { status: 'awaiting_doctor_review' },
            { assignedDoctorId: authUser.id },
            { rejectedByDoctorId: authUser.id },
          ],
        }

    const consultations = await prisma.consultationRequest.findMany({
      where: whereClause,
      include: {
        patient: {
          select: {
            id: true,
            patientCode: true,
            fullName: true,
            ageYears: true,
            sex: true,
            villageLocality: true,
            preferredLanguage: true,
          },
        },
        observations: {
          orderBy: [{ clientCreatedAt: 'desc' }, { serverReceivedAt: 'desc' }],
        },
        doctorNote: {
          select: { id: true, doctorId: true, finalizedAt: true, updatedAtServer: true },
        },
        demoPrescription: {
          select: { id: true, doctorId: true, isDemo: true, updatedAtServer: true },
        },
      },
      orderBy: [{ emergencyWarningShown: 'desc' }, { serverReceivedAt: 'desc' }],
      take: 50,
    })

    res.status(200).json({
      queue: consultations.map((c) => ({
        id: c.id,
        patientId: c.patientId,
        assignedDoctorId: c.assignedDoctorId,
        status: c.status,
        chiefComplaintSummary: c.chiefComplaintSummary,
        clientNetworkHint: c.clientNetworkHint,
        suggestedMode: c.suggestedMode,
        selectedMode: c.selectedMode,
        simulatedSessionStatus: c.simulatedSessionStatus,
        emergencyWarningShown: c.emergencyWarningShown,
        simulatedAttachments: c.simulatedAttachmentsJson,
        rejectionReason: c.rejectionReason,
        revision: c.revision,
        clientCreatedAt: c.clientCreatedAt.toISOString(),
        serverReceivedAt: c.serverReceivedAt.toISOString(),
        patient: c.patient,
        observationCount: c.observations.length,
        hasDoctorNote: Boolean(c.doctorNote),
        hasDemoPrescription: Boolean(c.demoPrescription),
      })),
    })
  })

  router.get('/consultations/:id', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const consultationId = String(req.params.id)
    const access = await loadConsultationForDoctor(prisma, consultationId, authUser.id)
    if ('errorStatus' in access) {
      sendScopedError(res, access)
      return
    }

    const detail = await prisma.consultationRequest.findUniqueOrThrow({
      where: { id: consultationId },
      include: {
        patient: {
          select: {
            id: true,
            patientCode: true,
            fullName: true,
            ageYears: true,
            sex: true,
            villageLocality: true,
            phoneNumber: true,
            preferredLanguage: true,
            clientCreatedAt: true,
          },
        },
        consent: true,
        observations: {
          include: {
            creator: { select: { id: true, displayName: true, role: true } },
          },
          orderBy: [{ clientCreatedAt: 'desc' }, { serverReceivedAt: 'desc' }],
        },
        doctorNote: true,
        aiDraft: true,
        demoPrescription: true,
        referrals: {
          include: {
            statusHistory: {
              include: { changedByUser: { select: { id: true, displayName: true, role: true } } },
              orderBy: { changedAtServer: 'asc' },
            },
          },
          orderBy: { serverReceivedAt: 'desc' },
        },
        followUps: {
          orderBy: { scheduledDate: 'asc' },
        },
        messages: {
          include: {
            creator: { select: { id: true, displayName: true, role: true } },
          },
          orderBy: [{ clientCreatedAt: 'asc' }, { serverSeq: 'asc' }],
        },
      },
    })

    const priorConsultations = await prisma.consultationRequest.findMany({
      where: {
        patientId: detail.patientId,
        id: { not: detail.id },
      },
      include: {
        observations: {
          include: { creator: { select: { id: true, displayName: true, role: true } } },
          orderBy: [{ clientCreatedAt: 'desc' }],
        },
        doctorNote: {
          select: {
            id: true,
            doctorId: true,
            assessmentNotes: true,
            adviceAndPrescription: true,
            finalizedAt: true,
          },
        },
        demoPrescription: {
          select: {
            id: true,
            isDemo: true,
            demoLabel: true,
            medicationsJson: true,
            generalAdvice: true,
            updatedAtServer: true,
          },
        },
      },
      orderBy: [{ serverReceivedAt: 'desc' }],
      take: 20,
    })

    await recordAuditLog(prisma, {
      actorUserId: authUser.id,
      actorRole: authUser.role,
      action: 'DOCTOR_CASE_VIEWED',
      targetType: 'consultation_request',
      targetId: detail.id,
      metadata: {
        consultationRequestId: detail.id,
        patientId: detail.patientId,
      },
    })

    res.status(200).json({
      simulatedLabel: SIMULATED_SESSION_LABEL,
      consultation: {
        id: detail.id,
        patientId: detail.patientId,
        consentId: detail.consentId,
        assignedDoctorId: detail.assignedDoctorId,
        status: detail.status,
        chiefComplaintSummary: detail.chiefComplaintSummary,
        clientNetworkHint: detail.clientNetworkHint,
        suggestedMode: detail.suggestedMode,
        selectedMode: detail.selectedMode,
        modeSelectedByDoctorId: detail.modeSelectedByDoctorId,
        modeSelectedAt: detail.modeSelectedAt?.toISOString() ?? null,
        simulatedSessionStatus: detail.simulatedSessionStatus,
        rejectedByDoctorId: detail.rejectedByDoctorId,
        rejectionReason: detail.rejectionReason,
        rejectedAt: detail.rejectedAt?.toISOString() ?? null,
        emergencyWarningShown: detail.emergencyWarningShown,
        simulatedAttachments: detail.simulatedAttachmentsJson,
        revision: detail.revision,
        clientCreatedAt: detail.clientCreatedAt.toISOString(),
        serverReceivedAt: detail.serverReceivedAt.toISOString(),
      },
      patient: {
        ...detail.patient,
        clientCreatedAt: detail.patient.clientCreatedAt.toISOString(),
      },
      latestConsent: {
        id: detail.consent.id,
        consentVersion: detail.consent.consentVersion,
        consentGiven: detail.consent.consentGiven,
        noticeLanguage: detail.consent.noticeLanguage,
        clientCreatedAt: detail.consent.clientCreatedAt.toISOString(),
      },
      observations: detail.observations.map((obs) => ({
        ...serializeObservation(obs),
        recordedBy: obs.creator,
      })),
      patientHistory: priorConsultations.map((past) => ({
        id: past.id,
        status: past.status,
        chiefComplaintSummary: past.chiefComplaintSummary,
        selectedMode: past.selectedMode,
        clientCreatedAt: past.clientCreatedAt.toISOString(),
        serverReceivedAt: past.serverReceivedAt.toISOString(),
        observations: past.observations.map((obs) => ({
          ...serializeObservation(obs),
          recordedBy: obs.creator,
        })),
        doctorNote: past.doctorNote,
        demoPrescription: past.demoPrescription,
      })),
      doctorNote: detail.doctorNote,
      ...(detail.aiDraft ? { aiDraft: serializeAiDraft(detail.aiDraft) } : {}),
      demoPrescription: detail.demoPrescription,
      referrals: detail.referrals.map((r) => serializeReferral(r, authUser.role)),
      followUps: detail.followUps.map((f) => serializeFollowUp(f, getTodayUtcDateString())),
      messages: detail.messages.map((m) => ({
        id: m.id,
        consultationRequestId: m.consultationRequestId,
        createdBy: m.createdBy,
        senderRole: m.senderRole,
        senderName: m.creator.displayName,
        messageText: m.messageText,
        isSimulatedContext: m.isSimulatedContext,
        clientCreatedAt: m.clientCreatedAt.toISOString(),
        serverReceivedAt: m.serverReceivedAt.toISOString(),
      })),
    })
  })

  router.post('/consultations/:id/accept', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const parsed = acceptConsultationSchema.safeParse(req.body ?? {})
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_INPUT',
          message: 'Invalid accept consultation payload',
          details: parsed.error.flatten().fieldErrors,
        },
      })
      return
    }

    const consultationId = String(req.params.id)
    const access = await loadConsultationForDoctor(prisma, consultationId, authUser.id)
    if ('errorStatus' in access) {
      sendScopedError(res, access)
      return
    }

    if (access.consultation.status !== 'awaiting_doctor_review') {
      res.status(409).json({
        error: {
          code: 'INVALID_CONSULTATION_STATE',
          message: 'Only awaiting consultations can be accepted',
        },
      })
      return
    }

    const now = new Date()
    const updated = await prisma.consultationRequest.update({
      where: { id: consultationId },
      data: {
        status: 'in_consultation',
        assignedDoctorId: authUser.id,
        ...(parsed.data.selectedMode
          ? {
              selectedMode: parsed.data.selectedMode,
              modeSelectedByDoctorId: authUser.id,
              modeSelectedAt: now,
            }
          : {}),
        revision: { increment: 1 },
      },
    })

    await recordAuditLog(prisma, {
      actorUserId: authUser.id,
      actorRole: authUser.role,
      action: 'CONSULTATION_ACCEPTED',
      targetType: 'consultation_request',
      targetId: updated.id,
      metadata: {
        consultationRequestId: updated.id,
        selectedMode: updated.selectedMode,
      },
    })

    res.status(200).json({
      consultation: {
        id: updated.id,
        status: updated.status,
        assignedDoctorId: updated.assignedDoctorId,
        selectedMode: updated.selectedMode,
        simulatedSessionStatus: updated.simulatedSessionStatus,
        revision: updated.revision,
      },
    })
  })

  router.post('/consultations/:id/reject', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const parsed = rejectConsultationSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_INPUT',
          message: 'A brief rejection reason (3-300 characters) is required',
          details: parsed.error.flatten().fieldErrors,
        },
      })
      return
    }

    const consultationId = String(req.params.id)
    const access = await loadConsultationForDoctor(prisma, consultationId, authUser.id)
    if ('errorStatus' in access) {
      sendScopedError(res, access)
      return
    }

    if (
      access.consultation.status !== 'awaiting_doctor_review' &&
      access.consultation.status !== 'in_consultation'
    ) {
      res.status(409).json({
        error: {
          code: 'INVALID_CONSULTATION_STATE',
          message: 'Consultation cannot be rejected in its current state',
        },
      })
      return
    }

    const updated = await prisma.consultationRequest.update({
      where: { id: consultationId },
      data: {
        status: 'cancelled',
        rejectedByDoctorId: authUser.id,
        rejectionReason: parsed.data.reason,
        rejectedAt: new Date(),
        revision: { increment: 1 },
      },
    })

    await recordAuditLog(prisma, {
      actorUserId: authUser.id,
      actorRole: authUser.role,
      action: 'CONSULTATION_REJECTED',
      targetType: 'consultation_request',
      targetId: updated.id,
      metadata: {
        consultationRequestId: updated.id,
        previousStatus: access.consultation.status,
        hasReason: true,
      },
    })

    res.status(200).json({
      consultation: {
        id: updated.id,
        status: updated.status,
        rejectedByDoctorId: updated.rejectedByDoctorId,
        rejectionReason: updated.rejectionReason,
        revision: updated.revision,
      },
    })
  })

  router.patch('/consultations/:id/mode', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const parsed = selectConsultationModeSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_MODE_INPUT',
          message: 'Consultation mode must be video, audio, text, or asynchronous',
          details: parsed.error.flatten().fieldErrors,
        },
      })
      return
    }

    const consultationId = String(req.params.id)
    const access = await loadConsultationForDoctor(prisma, consultationId, authUser.id, {
      requireAssignedToSelf: true,
    })
    if ('errorStatus' in access) {
      sendScopedError(res, access)
      return
    }

    if (access.consultation.status === 'cancelled') {
      res.status(409).json({
        error: {
          code: 'INVALID_CONSULTATION_STATE',
          message: 'Cannot change mode on a cancelled consultation',
        },
      })
      return
    }

    // Network hint is informational only; doctor explicitly chooses any mode
    const updated = await prisma.consultationRequest.update({
      where: { id: consultationId },
      data: {
        selectedMode: parsed.data.selectedMode,
        modeSelectedByDoctorId: authUser.id,
        modeSelectedAt: new Date(),
        revision: { increment: 1 },
      },
    })

    await recordAuditLog(prisma, {
      actorUserId: authUser.id,
      actorRole: authUser.role,
      action: 'CONSULTATION_MODE_SELECTED',
      targetType: 'consultation_request',
      targetId: updated.id,
      metadata: {
        consultationRequestId: updated.id,
        selectedMode: updated.selectedMode,
      },
    })

    res.status(200).json({
      consultation: {
        id: updated.id,
        selectedMode: updated.selectedMode,
        modeSelectedByDoctorId: updated.modeSelectedByDoctorId,
        modeSelectedAt: updated.modeSelectedAt?.toISOString() ?? null,
        clientNetworkHint: updated.clientNetworkHint,
        revision: updated.revision,
      },
    })
  })

  router.patch('/consultations/:id/session-status', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const parsed = updateSessionStatusSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_SESSION_STATUS',
          message: 'Invalid simulated session status payload',
          details: parsed.error.flatten().fieldErrors,
        },
      })
      return
    }

    const consultationId = String(req.params.id)
    const access = await loadConsultationForDoctor(prisma, consultationId, authUser.id, {
      requireAssignedToSelf: true,
    })
    if ('errorStatus' in access) {
      sendScopedError(res, access)
      return
    }

    if (access.consultation.status === 'cancelled') {
      res.status(409).json({
        error: {
          code: 'INVALID_CONSULTATION_STATE',
          message: 'Cannot update simulated session on a cancelled consultation',
        },
      })
      return
    }

    const updated = await prisma.consultationRequest.update({
      where: { id: consultationId },
      data: {
        simulatedSessionStatus: parsed.data.simulatedSessionStatus,
        ...(parsed.data.consultationStatus ? { status: parsed.data.consultationStatus } : {}),
        revision: { increment: 1 },
      },
    })

    await recordAuditLog(prisma, {
      actorUserId: authUser.id,
      actorRole: authUser.role,
      action: 'SIMULATED_SESSION_STATUS_UPDATED',
      targetType: 'consultation_request',
      targetId: updated.id,
      metadata: {
        consultationRequestId: updated.id,
        simulatedSessionStatus: updated.simulatedSessionStatus,
        consultationStatus: updated.status,
      },
    })

    res.status(200).json({
      simulatedLabel: SIMULATED_SESSION_LABEL,
      consultation: {
        id: updated.id,
        status: updated.status,
        simulatedSessionStatus: updated.simulatedSessionStatus,
        selectedMode: updated.selectedMode,
        revision: updated.revision,
      },
    })
  })

  router.post('/consultations/:id/messages', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const parsed = createDoctorMessageSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_MESSAGE_INPUT',
          message: 'Invalid simulated message payload',
          details: parsed.error.flatten().fieldErrors,
        },
      })
      return
    }

    const consultationId = String(req.params.id)
    const access = await loadConsultationForDoctor(prisma, consultationId, authUser.id, {
      requireAssignedToSelf: true,
    })
    if ('errorStatus' in access) {
      sendScopedError(res, access)
      return
    }

    if (access.consultation.status === 'cancelled') {
      res.status(409).json({
        error: {
          code: 'INVALID_CONSULTATION_STATE',
          message: 'Cannot send messages on a cancelled consultation',
        },
      })
      return
    }

    const existing = await prisma.consultationMessage.findUnique({ where: { id: parsed.data.id } })
    if (existing) {
      res.status(409).json({
        error: { code: 'MESSAGE_ID_EXISTS', message: 'Message ID already exists' },
      })
      return
    }

    const created = await prisma.consultationMessage.create({
      data: {
        id: parsed.data.id,
        consultationRequestId: consultationId,
        createdBy: authUser.id,
        senderRole: 'doctor',
        messageText: parsed.data.messageText,
        isSimulatedContext: true,
        deviceId: 'doctor-web-sim',
        clientCreatedAt: new Date(parsed.data.clientCreatedAt),
      },
      include: {
        creator: { select: { id: true, displayName: true, role: true } },
      },
    })

    await recordAuditLog(prisma, {
      actorUserId: authUser.id,
      actorRole: authUser.role,
      action: 'CONSULTATION_MESSAGE_SENT',
      targetType: 'consultation_message',
      targetId: created.id,
      metadata: {
        consultationRequestId: consultationId,
        messageId: created.id,
        isSimulatedContext: true,
      },
    })

    res.status(201).json({
      message: {
        id: created.id,
        consultationRequestId: created.consultationRequestId,
        createdBy: created.createdBy,
        senderRole: created.senderRole,
        senderName: created.creator.displayName,
        messageText: created.messageText,
        isSimulatedContext: created.isSimulatedContext,
        clientCreatedAt: created.clientCreatedAt.toISOString(),
        serverReceivedAt: created.serverReceivedAt.toISOString(),
      },
    })
  })

  router.post('/consultations/:id/notes', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const parsed = doctorNoteSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_NOTE_INPUT',
          message: 'Invalid clinical note payload',
          details: parsed.error.flatten().fieldErrors,
        },
      })
      return
    }

    const consultationId = String(req.params.id)
    if (!isValidUuid(consultationId)) {
      res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid consultation ID' } })
      return
    }

    const existingNote = await prisma.doctorNote.findUnique({
      where: { consultationRequestId: consultationId },
    })
    if (existingNote) {
      if (existingNote.doctorId !== authUser.id) {
        res.status(403).json({
          error: {
            code: 'FORBIDDEN',
            message: 'Cannot create or overwrite another doctor’s clinical note',
          },
        })
        return
      }
      res.status(409).json({
        error: {
          code: 'NOTE_ALREADY_EXISTS',
          message: 'Clinical note already exists; use PATCH to update',
        },
      })
      return
    }

    const access = await loadConsultationForDoctor(prisma, consultationId, authUser.id, {
      requireAssignedToSelf: true,
    })
    if ('errorStatus' in access) {
      sendScopedError(res, access)
      return
    }

    if (access.consultation.status === 'cancelled') {
      res.status(409).json({
        error: {
          code: 'INVALID_CONSULTATION_STATE',
          message: 'Cannot add clinical notes to a cancelled consultation',
        },
      })
      return
    }

    const noteId = crypto.randomUUID()
    const created = await prisma.$transaction(async (tx) => {
      const note = await tx.doctorNote.create({
        data: {
          id: noteId,
          consultationRequestId: consultationId,
          doctorId: authUser.id,
          assessmentNotes: parsed.data.assessmentNotes,
          adviceAndPrescription: parsed.data.adviceAndPrescription,
          isSimulatedSession: true,
        },
      })

      if (parsed.data.finalizeConsultation) {
        await tx.consultationRequest.update({
          where: { id: consultationId },
          data: {
            status: 'completed',
            simulatedSessionStatus: 'simulated_ended',
            revision: { increment: 1 },
          },
        })
      }

      return note
    })

    await recordAuditLog(prisma, {
      actorUserId: authUser.id,
      actorRole: authUser.role,
      action: 'DOCTOR_NOTE_CREATED',
      targetType: 'doctor_note',
      targetId: created.id,
      metadata: {
        consultationRequestId: consultationId,
        noteId: created.id,
        finalized: parsed.data.finalizeConsultation,
      },
    })

    res.status(201).json({ doctorNote: created })
  })

  router.patch('/consultations/:id/notes', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const parsed = doctorNoteSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_NOTE_INPUT',
          message: 'Invalid clinical note payload',
          details: parsed.error.flatten().fieldErrors,
        },
      })
      return
    }

    const consultationId = String(req.params.id)
    if (!isValidUuid(consultationId)) {
      res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid consultation ID' } })
      return
    }

    const existingNote = await prisma.doctorNote.findUnique({
      where: { consultationRequestId: consultationId },
    })
    if (!existingNote) {
      res.status(404).json({
        error: { code: 'NOT_FOUND', message: 'Clinical note not found' },
      })
      return
    }

    // Non-owner doctor cannot edit another doctor's clinical note
    if (existingNote.doctorId !== authUser.id) {
      res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'Only the authoring doctor may edit this clinical note',
        },
      })
      return
    }

    const updated = await prisma.$transaction(async (tx) => {
      const note = await tx.doctorNote.update({
        where: { id: existingNote.id },
        data: {
          assessmentNotes: parsed.data.assessmentNotes,
          adviceAndPrescription: parsed.data.adviceAndPrescription,
          revision: { increment: 1 },
        },
      })

      if (parsed.data.finalizeConsultation) {
        await tx.consultationRequest.update({
          where: { id: consultationId },
          data: {
            status: 'completed',
            simulatedSessionStatus: 'simulated_ended',
            revision: { increment: 1 },
          },
        })
      }

      return note
    })

    await recordAuditLog(prisma, {
      actorUserId: authUser.id,
      actorRole: authUser.role,
      action: 'DOCTOR_NOTE_UPDATED',
      targetType: 'doctor_note',
      targetId: updated.id,
      metadata: {
        consultationRequestId: consultationId,
        noteId: updated.id,
        finalized: parsed.data.finalizeConsultation,
      },
    })

    res.status(200).json({ doctorNote: updated })
  })

  router.post('/consultations/:id/prescription', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const parsed = demoPrescriptionSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_PRESCRIPTION_INPUT',
          message: 'Invalid demo prescription payload',
          details: parsed.error.flatten().fieldErrors,
        },
      })
      return
    }

    const consultationId = String(req.params.id)
    if (!isValidUuid(consultationId)) {
      res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid consultation ID' } })
      return
    }

    const existingPrescription = await prisma.demoPrescription.findUnique({
      where: { consultationRequestId: consultationId },
    })
    if (existingPrescription) {
      if (existingPrescription.doctorId !== authUser.id) {
        res.status(403).json({
          error: {
            code: 'FORBIDDEN',
            message: 'Cannot modify another doctor’s demo prescription',
          },
        })
        return
      }
      res.status(409).json({
        error: {
          code: 'PRESCRIPTION_ALREADY_EXISTS',
          message: 'Demo prescription already exists; use PATCH to update',
        },
      })
      return
    }

    const access = await loadConsultationForDoctor(prisma, consultationId, authUser.id, {
      requireAssignedToSelf: true,
    })
    if ('errorStatus' in access) {
      sendScopedError(res, access)
      return
    }

    if (access.consultation.status === 'cancelled') {
      res.status(409).json({
        error: {
          code: 'INVALID_CONSULTATION_STATE',
          message: 'Cannot create a demo prescription for a cancelled consultation',
        },
      })
      return
    }

    const created = await prisma.demoPrescription.create({
      data: {
        id: crypto.randomUUID(),
        consultationRequestId: consultationId,
        patientId: access.consultation.patientId,
        doctorId: authUser.id,
        isDemo: true,
        demoLabel: DEMO_PRESCRIPTION_LABEL,
        medicationsJson: parsed.data.medications as Prisma.InputJsonValue,
        generalAdvice: parsed.data.generalAdvice,
      },
    })

    await recordAuditLog(prisma, {
      actorUserId: authUser.id,
      actorRole: authUser.role,
      action: 'DEMO_PRESCRIPTION_CREATED',
      targetType: 'demo_prescription',
      targetId: created.id,
      metadata: {
        consultationRequestId: consultationId,
        prescriptionId: created.id,
        medicationCount: parsed.data.medications.length,
        isDemo: true,
      },
    })

    res.status(201).json({ demoPrescription: created })
  })

  router.patch('/consultations/:id/prescription', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const parsed = demoPrescriptionSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_PRESCRIPTION_INPUT',
          message: 'Invalid demo prescription payload',
          details: parsed.error.flatten().fieldErrors,
        },
      })
      return
    }

    const consultationId = String(req.params.id)
    if (!isValidUuid(consultationId)) {
      res.status(400).json({ error: { code: 'INVALID_ID', message: 'Invalid consultation ID' } })
      return
    }

    const existing = await prisma.demoPrescription.findUnique({
      where: { consultationRequestId: consultationId },
    })
    if (!existing) {
      res.status(404).json({
        error: { code: 'NOT_FOUND', message: 'Demo prescription not found' },
      })
      return
    }

    if (existing.doctorId !== authUser.id) {
      res.status(403).json({
        error: {
          code: 'FORBIDDEN',
          message: 'Only the authoring doctor may edit this demo prescription',
        },
      })
      return
    }

    const updated = await prisma.demoPrescription.update({
      where: { id: existing.id },
      data: {
        medicationsJson: parsed.data.medications as Prisma.InputJsonValue,
        generalAdvice: parsed.data.generalAdvice,
        revision: { increment: 1 },
      },
    })

    await recordAuditLog(prisma, {
      actorUserId: authUser.id,
      actorRole: authUser.role,
      action: 'DEMO_PRESCRIPTION_UPDATED',
      targetType: 'demo_prescription',
      targetId: updated.id,
      metadata: {
        consultationRequestId: consultationId,
        prescriptionId: updated.id,
        medicationCount: parsed.data.medications.length,
        isDemo: true,
      },
    })

    res.status(200).json({ demoPrescription: updated })
  })

  router.post('/consultations/:id/ai-draft', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const consultationId = String(req.params.id)
    const access = await loadConsultationForDoctor(prisma, consultationId, authUser.id)
    if ('errorStatus' in access) {
      sendScopedError(res, access)
      return
    }

    const existing = await prisma.aiDraft.findUnique({
      where: { consultationRequestId: consultationId },
    })
    if (existing && existing.status === 'approved') {
      res.status(409).json({
        error: {
          code: 'AI_DRAFT_ALREADY_APPROVED',
          message: 'Approved AI draft cannot be overwritten',
        },
      })
      return
    }

    const detail = await prisma.consultationRequest.findUniqueOrThrow({
      where: { id: consultationId },
      include: {
        patient: { select: { ageYears: true, sex: true } },
        observations: { orderBy: [{ clientCreatedAt: 'asc' }] },
      },
    })

    const generated = defaultAiProvider.generateDraft({
      consultationId: detail.id,
      patientAgeYears: detail.patient.ageYears,
      patientSex: detail.patient.sex,
      chiefComplaintSummary: detail.chiefComplaintSummary,
      observations: detail.observations.map((o) => ({
        id: o.id,
        observationType: o.observationType,
        valueJson: o.valueJson as Record<string, unknown>,
        clientCreatedAt: o.clientCreatedAt.toISOString(),
      })),
    })

    const saved = existing
      ? await prisma.aiDraft.update({
          where: { id: existing.id },
          data: {
            adapterName: generated.adapterName,
            status: 'draft',
            isDraft: true,
            isSimulated: true,
            disclaimer: generated.disclaimer,
            structuredSummary: generated.structuredSummary,
            missingInfoJson: generated.missingInfo as Prisma.InputJsonValue,
            warningFlagsJson: generated.warningFlags as Prisma.InputJsonValue,
            sourceObservationIds: generated.sourceObservationIds,
            reviewedByDoctorId: null,
            reviewedAt: null,
            reviewNotes: null,
          },
        })
      : await prisma.aiDraft.create({
          data: {
            id: crypto.randomUUID(),
            consultationRequestId: consultationId,
            adapterName: generated.adapterName,
            status: 'draft',
            isDraft: true,
            isSimulated: true,
            disclaimer: generated.disclaimer,
            structuredSummary: generated.structuredSummary,
            missingInfoJson: generated.missingInfo as Prisma.InputJsonValue,
            warningFlagsJson: generated.warningFlags as Prisma.InputJsonValue,
            sourceObservationIds: generated.sourceObservationIds,
          },
        })

    await recordAuditLog(prisma, {
      actorUserId: authUser.id,
      actorRole: authUser.role,
      action: 'AI_DRAFT_GENERATED',
      targetType: 'ai_draft',
      targetId: saved.id,
      metadata: {
        consultationRequestId: consultationId,
        aiDraftId: saved.id,
        sourceCount: generated.sourceObservationIds.length,
        isDraft: true,
        isSimulated: true,
      },
    })

    res.status(existing ? 200 : 201).json({ aiDraft: serializeAiDraft(saved) })
  })

  router.post('/consultations/:id/ai-draft/approve', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const parsed = approveAiDraftSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_AI_APPROVAL_INPUT',
          message: 'Explicit clinical note text is required to approve an AI draft',
          details: parsed.error.flatten().fieldErrors,
        },
      })
      return
    }

    const consultationId = String(req.params.id)
    const access = await loadConsultationForDoctor(prisma, consultationId, authUser.id, {
      requireAssignedToSelf: true,
    })
    if ('errorStatus' in access) {
      sendScopedError(res, access)
      return
    }

    const existingDraft = await prisma.aiDraft.findUnique({
      where: { consultationRequestId: consultationId },
    })
    if (!existingDraft) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'AI draft not found' } })
      return
    }

    if (existingDraft.status !== 'draft') {
      res.status(409).json({
        error: {
          code: 'INVALID_AI_DRAFT_STATE',
          message: `AI draft is already ${existingDraft.status}`,
        },
      })
      return
    }

    const existingNote = await prisma.doctorNote.findUnique({
      where: { consultationRequestId: consultationId },
    })
    if (existingNote) {
      if (existingNote.doctorId !== authUser.id) {
        res.status(403).json({
          error: { code: 'FORBIDDEN', message: 'Cannot overwrite another doctor’s clinical note' },
        })
        return
      }
      res.status(409).json({
        error: {
          code: 'NOTE_ALREADY_EXISTS',
          message: 'A clinical note already exists for this consultation',
        },
      })
      return
    }

    const noteId = crypto.randomUUID()
    const { aiDraft, doctorNote } = await prisma.$transaction(async (tx) => {
      const updatedDraft = await tx.aiDraft.update({
        where: { id: existingDraft.id },
        data: {
          status: 'approved',
          reviewedByDoctorId: authUser.id,
          reviewedAt: new Date(),
          reviewNotes: parsed.data.reviewNotes ?? null,
        },
      })

      const createdNote = await tx.doctorNote.create({
        data: {
          id: noteId,
          consultationRequestId: consultationId,
          doctorId: authUser.id,
          sourceAiDraftId: existingDraft.id,
          assessmentNotes: parsed.data.assessmentNotes,
          adviceAndPrescription: parsed.data.adviceAndPrescription,
          isSimulatedSession: true,
        },
      })

      if (parsed.data.finalizeConsultation) {
        await tx.consultationRequest.update({
          where: { id: consultationId },
          data: {
            status: 'completed',
            simulatedSessionStatus: 'simulated_ended',
            revision: { increment: 1 },
          },
        })
      }

      return { aiDraft: updatedDraft, doctorNote: createdNote }
    })

    await recordAuditLog(prisma, {
      actorUserId: authUser.id,
      actorRole: authUser.role,
      action: 'AI_DRAFT_APPROVED',
      targetType: 'ai_draft',
      targetId: aiDraft.id,
      metadata: {
        consultationRequestId: consultationId,
        aiDraftId: aiDraft.id,
        doctorNoteId: doctorNote.id,
        finalized: parsed.data.finalizeConsultation,
      },
    })

    res.status(201).json({
      aiDraft: serializeAiDraft(aiDraft),
      doctorNote,
    })
  })

  router.post('/consultations/:id/ai-draft/reject', async (req: Request, res: Response) => {
    const authUser = getAuthUserOrThrow(req)
    const parsed = rejectAiDraftSchema.safeParse(req.body)
    if (!parsed.success) {
      res.status(400).json({
        error: {
          code: 'INVALID_AI_REJECT_INPUT',
          message: 'A rejection review note (3-500 characters) is required',
          details: parsed.error.flatten().fieldErrors,
        },
      })
      return
    }

    const consultationId = String(req.params.id)
    const access = await loadConsultationForDoctor(prisma, consultationId, authUser.id, {
      requireAssignedToSelf: true,
    })
    if ('errorStatus' in access) {
      sendScopedError(res, access)
      return
    }

    const existingDraft = await prisma.aiDraft.findUnique({
      where: { consultationRequestId: consultationId },
    })
    if (!existingDraft) {
      res.status(404).json({ error: { code: 'NOT_FOUND', message: 'AI draft not found' } })
      return
    }

    if (existingDraft.status !== 'draft') {
      res.status(409).json({
        error: {
          code: 'INVALID_AI_DRAFT_STATE',
          message: `AI draft is already ${existingDraft.status}`,
        },
      })
      return
    }

    const updatedDraft = await prisma.aiDraft.update({
      where: { id: existingDraft.id },
      data: {
        status: 'rejected',
        reviewedByDoctorId: authUser.id,
        reviewedAt: new Date(),
        reviewNotes: parsed.data.reviewNotes,
      },
    })

    await recordAuditLog(prisma, {
      actorUserId: authUser.id,
      actorRole: authUser.role,
      action: 'AI_DRAFT_REJECTED',
      targetType: 'ai_draft',
      targetId: updatedDraft.id,
      metadata: {
        consultationRequestId: consultationId,
        aiDraftId: updatedDraft.id,
      },
    })

    res.status(200).json({ aiDraft: serializeAiDraft(updatedDraft) })
  })

  return router
}
