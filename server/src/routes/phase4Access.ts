import type { Request, Response } from 'express'
import { z } from 'zod'
import type {
  ClinicalObservation,
  ConsentRecord,
  ConsultationRequest,
  Patient,
  PrismaClient,
} from '../generated/prisma/client.js'
import type { AuthenticatedUser } from '../middleware/auth.js'

const uuidSchema = z.string().uuid()

export function isValidUuid(value: string): boolean {
  return uuidSchema.safeParse(value).success
}

export async function resolveAuthorizedPatient(
  prisma: PrismaClient,
  authUser: AuthenticatedUser,
  patientId: string,
): Promise<{ patient: Patient } | { errorStatus: 400 | 403 | 404; code: string; message: string }> {
  if (!isValidUuid(patientId)) {
    return { errorStatus: 400, code: 'INVALID_ID', message: 'Invalid patient ID' }
  }

  const patient = await prisma.patient.findUnique({ where: { id: patientId } })
  if (!patient) {
    return { errorStatus: 404, code: 'NOT_FOUND', message: 'Patient record not found' }
  }

  if (authUser.role === 'patient') {
    if (patient.linkedUserId !== authUser.id) {
      return { errorStatus: 403, code: 'FORBIDDEN', message: 'Access restricted to your own record' }
    }
    return { patient }
  }

  if (authUser.role === 'health_worker') {
    if (!authUser.facilityId || patient.facilityId !== authUser.facilityId) {
      return {
        errorStatus: 403,
        code: 'FORBIDDEN',
        message: 'Patient record belongs to another facility',
      }
    }
    return { patient }
  }

  return { errorStatus: 403, code: 'FORBIDDEN', message: 'Insufficient role permissions' }
}

export function sendPatientScopeError(
  res: Response,
  result: { errorStatus: 400 | 403 | 404; code: string; message: string },
): void {
  res.status(result.errorStatus).json({
    error: { code: result.code, message: result.message },
  })
}

export function serializePatient(patient: Patient) {
  return {
    id: patient.id,
    linkedUserId: patient.linkedUserId,
    patientCode: patient.patientCode,
    fullName: patient.fullName,
    ageYears: patient.ageYears,
    sex: patient.sex,
    villageLocality: patient.villageLocality,
    phoneNumber: patient.phoneNumber,
    preferredLanguage: patient.preferredLanguage,
    facilityId: patient.facilityId,
    createdBy: patient.createdBy,
    deviceId: patient.deviceId,
    revision: patient.revision,
    clientCreatedAt: patient.clientCreatedAt.toISOString(),
    serverReceivedAt: patient.serverReceivedAt.toISOString(),
  }
}

export function serializeConsent(consent: ConsentRecord) {
  return {
    id: consent.id,
    patientId: consent.patientId,
    consentVersion: consent.consentVersion,
    consentGiven: consent.consentGiven,
    assistedByUserId: consent.assistedByUserId,
    noticeLanguage: consent.noticeLanguage,
    createdBy: consent.createdBy,
    deviceId: consent.deviceId,
    revision: consent.revision,
    clientCreatedAt: consent.clientCreatedAt.toISOString(),
    serverReceivedAt: consent.serverReceivedAt.toISOString(),
  }
}

export function serializeObservation(obs: ClinicalObservation) {
  return {
    id: obs.id,
    patientId: obs.patientId,
    consultationRequestId: obs.consultationRequestId,
    observationType: obs.observationType,
    valueJson: obs.valueJson,
    createdBy: obs.createdBy,
    deviceId: obs.deviceId,
    supersedesObservationId: obs.supersedesObservationId,
    revision: obs.revision,
    clientCreatedAt: obs.clientCreatedAt.toISOString(),
    serverReceivedAt: obs.serverReceivedAt.toISOString(),
  }
}

export function serializeConsultation(
  consult: ConsultationRequest & {
    patient?: Pick<Patient, 'id' | 'patientCode' | 'fullName' | 'villageLocality'>
    observations?: ClinicalObservation[]
  },
) {
  return {
    id: consult.id,
    patientId: consult.patientId,
    consentId: consult.consentId,
    createdBy: consult.createdBy,
    assignedDoctorId: consult.assignedDoctorId,
    status: consult.status,
    chiefComplaintSummary: consult.chiefComplaintSummary,
    clientNetworkHint: consult.clientNetworkHint,
    selectedMode: consult.selectedMode,
    simulatedSessionStatus: consult.simulatedSessionStatus,
    emergencyWarningShown: consult.emergencyWarningShown,
    emergencyActionRequired: consult.emergencyWarningShown,
    simulatedAttachments: consult.simulatedAttachmentsJson,
    deviceId: consult.deviceId,
    revision: consult.revision,
    clientCreatedAt: consult.clientCreatedAt.toISOString(),
    serverReceivedAt: consult.serverReceivedAt.toISOString(),
    ...(consult.patient ? { patient: consult.patient } : {}),
    ...(consult.observations
      ? { observations: consult.observations.map(serializeObservation) }
      : {}),
  }
}

export function getAuthUserOrThrow(req: Request): AuthenticatedUser {
  if (!req.authUser) {
    throw new Error('authUser missing after requireAuth middleware')
  }
  return req.authUser
}
