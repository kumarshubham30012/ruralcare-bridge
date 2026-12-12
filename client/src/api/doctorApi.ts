import type { ObservationRecord, SimulatedAttachmentMeta } from './phase4Api'
import type { FollowUpRecord, ReferralRecord } from './phase6Api'

export type ConsultationStatus =
  | 'awaiting_doctor_review'
  | 'in_consultation'
  | 'completed'
  | 'referred'
  | 'cancelled'

export type ConsultationMode = 'video' | 'audio' | 'text' | 'asynchronous'
export type DoctorAvailabilityStatus = 'available' | 'busy' | 'offline'
export type SimulatedSessionStatus =
  | 'not_started'
  | 'simulated_connected'
  | 'simulated_on_hold'
  | 'simulated_ended'

export interface DoctorQueueItem {
  id: string
  patientId: string
  assignedDoctorId: string | null
  status: ConsultationStatus
  chiefComplaintSummary: string
  clientNetworkHint: 'offline' | 'slow' | 'good' | null
  suggestedMode: ConsultationMode | null
  selectedMode: ConsultationMode | null
  simulatedSessionStatus: SimulatedSessionStatus
  emergencyWarningShown: boolean
  simulatedAttachments: SimulatedAttachmentMeta[]
  rejectionReason: string | null
  revision: number
  clientCreatedAt: string
  serverReceivedAt: string
  patient: {
    id: string
    patientCode: string
    fullName: string
    ageYears: number
    sex: string
    villageLocality: string
    preferredLanguage: string
  }
  observationCount: number
  hasDoctorNote: boolean
  hasDemoPrescription: boolean
}

export interface DoctorObservationRecord extends ObservationRecord {
  recordedBy: {
    id: string
    displayName: string
    role: string
  }
}

export interface DoctorNoteRecord {
  id: string
  consultationRequestId: string
  doctorId: string
  assessmentNotes: string
  adviceAndPrescription: string
  isSimulatedSession: boolean
  revision: number
  finalizedAt: string
  updatedAtServer: string
}

export interface DemoMedicationItem {
  medicationName: string
  strengthText: string
  instructionsText: string
  durationText: string
}

export interface DemoPrescriptionRecord {
  id: string
  consultationRequestId: string
  patientId: string
  doctorId: string
  isDemo: boolean
  demoLabel: string
  medicationsJson: DemoMedicationItem[]
  generalAdvice: string
  revision: number
  createdAtServer: string
  updatedAtServer: string
}

export interface DoctorMessageRecord {
  id: string
  consultationRequestId: string
  createdBy: string
  senderRole: string
  senderName: string
  messageText: string
  isSimulatedContext: boolean
  clientCreatedAt: string
  serverReceivedAt: string
}

export interface DoctorHistoryEntry {
  id: string
  status: ConsultationStatus
  chiefComplaintSummary: string
  selectedMode: ConsultationMode | null
  clientCreatedAt: string
  serverReceivedAt: string
  observations: DoctorObservationRecord[]
  doctorNote: {
    id: string
    doctorId: string
    assessmentNotes: string
    adviceAndPrescription: string
    finalizedAt: string
  } | null
  demoPrescription: {
    id: string
    isDemo: boolean
    demoLabel: string
    medicationsJson: DemoMedicationItem[]
    generalAdvice: string
    updatedAtServer: string
  } | null
}

export interface AiDraftRecord {
  id: string
  consultationRequestId: string
  adapterName: string
  status: 'draft' | 'approved' | 'rejected'
  isDraft: true
  isSimulated: true
  disclaimer: string
  structuredSummary: string
  missingInfo: string[]
  warningFlags: string[]
  sourceObservationIds: string[]
  reviewedByDoctorId: string | null
  reviewedAt: string | null
  reviewNotes: string | null
  generatedAt: string
}

export interface DoctorCaseDetail {
  simulatedLabel: string
  consultation: {
    id: string
    patientId: string
    consentId: string
    assignedDoctorId: string | null
    status: ConsultationStatus
    chiefComplaintSummary: string
    clientNetworkHint: 'offline' | 'slow' | 'good' | null
    suggestedMode: ConsultationMode | null
    selectedMode: ConsultationMode | null
    modeSelectedByDoctorId: string | null
    modeSelectedAt: string | null
    simulatedSessionStatus: SimulatedSessionStatus
    rejectedByDoctorId: string | null
    rejectionReason: string | null
    rejectedAt: string | null
    emergencyWarningShown: boolean
    simulatedAttachments: SimulatedAttachmentMeta[]
    revision: number
    clientCreatedAt: string
    serverReceivedAt: string
  }
  patient: {
    id: string
    patientCode: string
    fullName: string
    ageYears: number
    sex: string
    villageLocality: string
    phoneNumber: string | null
    preferredLanguage: string
    clientCreatedAt: string
  }
  latestConsent: {
    id: string
    consentVersion: string
    consentGiven: boolean
    noticeLanguage: string
    clientCreatedAt: string
  }
  observations: DoctorObservationRecord[]
  patientHistory: DoctorHistoryEntry[]
  doctorNote: DoctorNoteRecord | null
  aiDraft?: AiDraftRecord
  demoPrescription: DemoPrescriptionRecord | null
  referrals: ReferralRecord[]
  followUps: FollowUpRecord[]
  messages: DoctorMessageRecord[]
}

async function doctorApiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  })

  const body = (await response.json()) as T & { error?: { message?: string } }
  if (!response.ok) {
    throw new Error(body.error?.message ?? `Request failed (${response.status})`)
  }
  return body
}

export async function getDoctorAvailability(): Promise<{
  availabilityStatus: DoctorAvailabilityStatus
  availabilityUpdatedAt: string | null
}> {
  return doctorApiJson('/api/doctor/availability')
}

export async function updateDoctorAvailability(
  availabilityStatus: DoctorAvailabilityStatus,
): Promise<{
  availabilityStatus: DoctorAvailabilityStatus
  availabilityUpdatedAt: string | null
}> {
  return doctorApiJson('/api/doctor/availability', {
    method: 'PATCH',
    body: JSON.stringify({ availabilityStatus }),
  })
}

export async function getDoctorQueue(status?: ConsultationStatus): Promise<DoctorQueueItem[]> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : ''
  const data = await doctorApiJson<{ queue: DoctorQueueItem[] }>(`/api/doctor/queue${qs}`)
  return data.queue
}

export async function getDoctorCaseDetail(consultationId: string): Promise<DoctorCaseDetail> {
  return doctorApiJson(`/api/doctor/consultations/${encodeURIComponent(consultationId)}`)
}

export async function acceptConsultation(
  consultationId: string,
  selectedMode?: ConsultationMode,
): Promise<void> {
  await doctorApiJson(`/api/doctor/consultations/${encodeURIComponent(consultationId)}/accept`, {
    method: 'POST',
    body: JSON.stringify(selectedMode ? { selectedMode } : {}),
  })
}

export async function rejectConsultation(consultationId: string, reason: string): Promise<void> {
  await doctorApiJson(`/api/doctor/consultations/${encodeURIComponent(consultationId)}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reason }),
  })
}

export async function selectConsultationMode(
  consultationId: string,
  selectedMode: ConsultationMode,
): Promise<void> {
  await doctorApiJson(`/api/doctor/consultations/${encodeURIComponent(consultationId)}/mode`, {
    method: 'PATCH',
    body: JSON.stringify({ selectedMode }),
  })
}

export async function updateSimulatedSessionStatus(
  consultationId: string,
  simulatedSessionStatus: SimulatedSessionStatus,
  consultationStatus?: 'in_consultation' | 'completed',
): Promise<void> {
  await doctorApiJson(
    `/api/doctor/consultations/${encodeURIComponent(consultationId)}/session-status`,
    {
      method: 'PATCH',
      body: JSON.stringify({
        simulatedSessionStatus,
        ...(consultationStatus ? { consultationStatus } : {}),
      }),
    },
  )
}

export async function sendDoctorMessage(
  consultationId: string,
  payload: { id: string; messageText: string; clientCreatedAt: string },
): Promise<DoctorMessageRecord> {
  const data = await doctorApiJson<{ message: DoctorMessageRecord }>(
    `/api/doctor/consultations/${encodeURIComponent(consultationId)}/messages`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
  return data.message
}

export async function saveDoctorNote(
  consultationId: string,
  hasExisting: boolean,
  payload: {
    assessmentNotes: string
    adviceAndPrescription: string
    finalizeConsultation: boolean
  },
): Promise<DoctorNoteRecord> {
  const data = await doctorApiJson<{ doctorNote: DoctorNoteRecord }>(
    `/api/doctor/consultations/${encodeURIComponent(consultationId)}/notes`,
    {
      method: hasExisting ? 'PATCH' : 'POST',
      body: JSON.stringify(payload),
    },
  )
  return data.doctorNote
}

export async function saveDemoPrescription(
  consultationId: string,
  hasExisting: boolean,
  payload: {
    medications: DemoMedicationItem[]
    generalAdvice: string
  },
): Promise<DemoPrescriptionRecord> {
  const data = await doctorApiJson<{ demoPrescription: DemoPrescriptionRecord }>(
    `/api/doctor/consultations/${encodeURIComponent(consultationId)}/prescription`,
    {
      method: hasExisting ? 'PATCH' : 'POST',
      body: JSON.stringify(payload),
    },
  )
  return data.demoPrescription
}

export async function generateAiDraft(consultationId: string): Promise<AiDraftRecord> {
  const data = await doctorApiJson<{ aiDraft: AiDraftRecord }>(
    `/api/doctor/consultations/${encodeURIComponent(consultationId)}/ai-draft`,
    { method: 'POST', body: JSON.stringify({}) },
  )
  return data.aiDraft
}

export async function approveAiDraft(
  consultationId: string,
  payload: {
    assessmentNotes: string
    adviceAndPrescription: string
    reviewNotes?: string
    finalizeConsultation: boolean
  },
): Promise<{ aiDraft: AiDraftRecord; doctorNote: DoctorNoteRecord }> {
  return doctorApiJson(
    `/api/doctor/consultations/${encodeURIComponent(consultationId)}/ai-draft/approve`,
    {
      method: 'POST',
      body: JSON.stringify(payload),
    },
  )
}

export async function rejectAiDraft(
  consultationId: string,
  reviewNotes: string,
): Promise<AiDraftRecord> {
  const data = await doctorApiJson<{ aiDraft: AiDraftRecord }>(
    `/api/doctor/consultations/${encodeURIComponent(consultationId)}/ai-draft/reject`,
    {
      method: 'POST',
      body: JSON.stringify({ reviewNotes }),
    },
  )
  return data.aiDraft
}
