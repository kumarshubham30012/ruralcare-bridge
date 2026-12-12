import type {
  FollowUp,
  Patient,
  Referral,
  ReferralStatusHistory,
  UserRole,
} from '../generated/prisma/client.js'
import type { AuthenticatedUser } from '../middleware/auth.js'
import {
  getAllowedNextTransitionsForRole,
  REFERRAL_PLAIN_LANGUAGE,
} from '../services/referralStateMachine.js'

export function checkCareRoleAccess(
  authUser: AuthenticatedUser,
): { ok: true } | { errorStatus: 403; code: string; message: string } {
  if (authUser.role === 'patient') {
    return { ok: true }
  }

  if (authUser.role === 'health_worker') {
    if (authUser.approvalStatus !== 'approved') {
      return {
        errorStatus: 403,
        code: 'WORKER_NOT_APPROVED',
        message: 'Health worker account is pending approval',
      }
    }
    if (!authUser.facilityId) {
      return {
        errorStatus: 403,
        code: 'FACILITY_REQUIRED',
        message: 'Health worker must be assigned to a facility',
      }
    }
    return { ok: true }
  }

  if (authUser.role === 'doctor') {
    if (
      authUser.approvalStatus !== 'approved' ||
      authUser.doctorVerificationStatus !== 'verified'
    ) {
      return {
        errorStatus: 403,
        code: 'DOCTOR_NOT_APPROVED',
        message:
          'Doctor account pending demo verification (demo verification, not an official credential check)',
      }
    }
    return { ok: true }
  }

  return { errorStatus: 403, code: 'FORBIDDEN', message: 'Insufficient role permissions' }
}

export function isScopedEntityAccessible(
  authUser: AuthenticatedUser,
  entity: {
    createdBy: string
    patient: Pick<Patient, 'linkedUserId' | 'facilityId'>
    consultationRequest?: { assignedDoctorId: string | null }
  },
): boolean {
  if (authUser.role === 'patient') {
    return entity.patient.linkedUserId === authUser.id
  }
  if (authUser.role === 'health_worker') {
    return Boolean(authUser.facilityId) && entity.patient.facilityId === authUser.facilityId
  }
  if (authUser.role === 'doctor') {
    return (
      entity.createdBy === authUser.id ||
      entity.consultationRequest?.assignedDoctorId === authUser.id
    )
  }
  return false
}

export function buildCareScopeWhere(authUser: AuthenticatedUser, patientId?: string) {
  if (authUser.role === 'patient') {
    return {
      ...(patientId ? { patientId } : {}),
      patient: { linkedUserId: authUser.id },
    }
  }
  if (authUser.role === 'health_worker') {
    return {
      ...(patientId ? { patientId } : {}),
      patient: { facilityId: authUser.facilityId },
    }
  }
  return {
    ...(patientId ? { patientId } : {}),
    OR: [
      { createdBy: authUser.id },
      { consultationRequest: { assignedDoctorId: authUser.id } },
    ],
  }
}

export function serializeReferral(
  referral: Referral & {
    patient?: Pick<Patient, 'id' | 'patientCode' | 'fullName' | 'villageLocality'>
    statusHistory?: Array<
      ReferralStatusHistory & {
        changedByUser?: { id: string; displayName: string; role: UserRole }
      }
    >
  },
  viewerRole: UserRole,
) {
  return {
    id: referral.id,
    consultationRequestId: referral.consultationRequestId,
    patientId: referral.patientId,
    createdBy: referral.createdBy,
    targetFacilityType: referral.targetFacilityType,
    targetFacilityName: referral.targetFacilityName,
    reasonCategory: referral.reasonCategory,
    clinicalSummary: referral.clinicalSummary,
    status: referral.status,
    plainLanguageStatus: REFERRAL_PLAIN_LANGUAGE[referral.status],
    allowedNextTransitions: getAllowedNextTransitionsForRole(referral.status, viewerRole),
    appointmentDate: referral.appointmentDate?.toISOString().slice(0, 10) ?? null,
    feedbackNotes: referral.feedbackNotes,
    revision: referral.revision,
    clientCreatedAt: referral.clientCreatedAt.toISOString(),
    serverReceivedAt: referral.serverReceivedAt.toISOString(),
    updatedAtServer: referral.updatedAtServer.toISOString(),
    ...(referral.patient ? { patient: referral.patient } : {}),
    ...(referral.statusHistory
      ? {
          statusHistory: referral.statusHistory.map((h) => ({
            id: h.id,
            referralId: h.referralId,
            fromStatus: h.fromStatus,
            toStatus: h.toStatus,
            changedByUserId: h.changedByUserId,
            changedByRole: h.changedByRole,
            changedByName: h.changedByUser?.displayName ?? null,
            note: h.note,
            changedAtServer: h.changedAtServer.toISOString(),
          })),
        }
      : {}),
  }
}

export type ComputedFollowUpStatus = 'scheduled' | 'missed' | 'completed' | 'rescheduled'

export function getTodayUtcDateString(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10)
}

export function computeFollowUpStatus(
  followUp: Pick<FollowUp, 'status' | 'scheduledDate'>,
  todayUtcDate: string = getTodayUtcDateString(),
): ComputedFollowUpStatus {
  const scheduledDateStr = followUp.scheduledDate.toISOString().slice(0, 10)
  if (followUp.status === 'scheduled' && scheduledDateStr < todayUtcDate) {
    return 'missed'
  }
  return followUp.status
}

export function explainFollowUpPlainLanguage(
  computedStatus: ComputedFollowUpStatus,
  scheduledDateStr: string,
): string {
  switch (computedStatus) {
    case 'missed':
      return `Follow-up planned for ${scheduledDateStr} was missed. Please contact your clinic or health worker.`
    case 'completed':
      return `Follow-up visit for ${scheduledDateStr} is completed.`
    case 'rescheduled':
      return `Follow-up for ${scheduledDateStr} was rescheduled.`
    case 'scheduled':
      return `Upcoming follow-up scheduled for ${scheduledDateStr}.`
  }
}

export function serializeFollowUp(
  followUp: FollowUp & {
    patient?: Pick<Patient, 'id' | 'patientCode' | 'fullName' | 'villageLocality'>
  },
  todayUtcDate: string = getTodayUtcDateString(),
) {
  const scheduledDateStr = followUp.scheduledDate.toISOString().slice(0, 10)
  const computedStatus = computeFollowUpStatus(followUp, todayUtcDate)

  return {
    id: followUp.id,
    consultationRequestId: followUp.consultationRequestId,
    patientId: followUp.patientId,
    createdBy: followUp.createdBy,
    scheduledDate: scheduledDateStr,
    instructions: followUp.instructions,
    status: followUp.status,
    computedStatus,
    plainLanguageStatus: explainFollowUpPlainLanguage(computedStatus, scheduledDateStr),
    revision: followUp.revision,
    clientCreatedAt: followUp.clientCreatedAt.toISOString(),
    serverReceivedAt: followUp.serverReceivedAt.toISOString(),
    updatedAtServer: followUp.updatedAtServer.toISOString(),
    ...(followUp.patient ? { patient: followUp.patient } : {}),
  }
}
