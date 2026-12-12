export type PatientSex = 'female' | 'male' | 'other' | 'prefer_not_to_say'

export interface PatientRecord {
  id: string
  linkedUserId: string | null
  patientCode: string
  fullName: string
  ageYears: number
  sex: PatientSex
  villageLocality: string
  phoneNumber: string | null
  preferredLanguage: string
  facilityId: string | null
  createdBy: string
  deviceId: string
  revision: number
  clientCreatedAt: string
  serverReceivedAt: string
}

export interface ConsentRecordDto {
  id: string
  patientId: string
  consentVersion: string
  consentGiven: boolean
  assistedByUserId: string | null
  noticeLanguage: string
  createdBy: string
  deviceId: string
  revision: number
  clientCreatedAt: string
  serverReceivedAt: string
}

export type ObservationType =
  | 'blood_pressure'
  | 'temperature_c'
  | 'spo2_pct'
  | 'heart_rate_bpm'
  | 'resp_rate'
  | 'blood_glucose_mgdl'
  | 'symptoms'

export interface ObservationRecord {
  id: string
  patientId: string
  consultationRequestId: string
  observationType: ObservationType
  valueJson: Record<string, unknown>
  createdBy: string
  deviceId: string
  supersedesObservationId: string | null
  revision: number
  clientCreatedAt: string
  serverReceivedAt: string
}

export interface SimulatedAttachmentMeta {
  filename: string
  type: string
  size: number
  simulated: true
}

export interface ConsultationRecord {
  id: string
  patientId: string
  consentId: string
  createdBy: string
  status: 'awaiting_doctor_review' | 'in_consultation' | 'completed' | 'referred' | 'cancelled'
  chiefComplaintSummary: string
  clientNetworkHint: 'offline' | 'slow' | 'good' | null
  emergencyWarningShown: boolean
  emergencyActionRequired: boolean
  simulatedAttachments: SimulatedAttachmentMeta[]
  deviceId: string
  revision: number
  clientCreatedAt: string
  serverReceivedAt: string
  patient?: {
    id: string
    patientCode: string
    fullName: string
    villageLocality: string
  }
  observations?: ObservationRecord[]
}

const SESSION_DEVICE_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? `web-${crypto.randomUUID()}`
    : 'web-demo-device'

export function getClientDeviceId(): string {
  return SESSION_DEVICE_ID
}

export function newClientUuid(): string {
  return crypto.randomUUID()
}

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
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

export async function searchPatients(query = ''): Promise<PatientRecord[]> {
  const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ''
  const data = await apiJson<{ patients: PatientRecord[] }>(`/api/patients${qs}`)
  return data.patients
}

export async function getPatientDetail(
  patientId: string,
): Promise<{ patient: PatientRecord; latestConsent: ConsentRecordDto | null }> {
  return apiJson(`/api/patients/${encodeURIComponent(patientId)}`)
}

export async function createPatient(payload: {
  id: string
  fullName: string
  ageYears: number
  sex: PatientSex
  villageLocality: string
  phoneNumber?: string
  preferredLanguage: 'en' | 'hi'
  deviceId: string
  clientCreatedAt: string
}): Promise<PatientRecord> {
  const data = await apiJson<{ patient: PatientRecord }>('/api/patients', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return data.patient
}

export async function createConsent(payload: {
  id: string
  patientId: string
  consentVersion: string
  consentGiven: boolean
  noticeLanguage: 'en' | 'hi'
  deviceId: string
  clientCreatedAt: string
}): Promise<ConsentRecordDto> {
  const data = await apiJson<{ consent: ConsentRecordDto }>('/api/consents', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return data.consent
}

export async function createConsultation(payload: {
  id: string
  patientId: string
  consentId: string
  chiefComplaintSummary: string
  emergencyFlag: boolean
  clientNetworkHint?: 'offline' | 'slow' | 'good'
  simulatedAttachments: SimulatedAttachmentMeta[]
  initialObservations: Array<{
    id: string
    observationType: ObservationType
    value: Record<string, unknown>
  }>
  deviceId: string
  clientCreatedAt: string
}): Promise<{ consultation: ConsultationRecord; idempotentReplay: boolean }> {
  return apiJson('/api/consultations', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function listConsultations(patientId?: string): Promise<ConsultationRecord[]> {
  const qs = patientId ? `?patientId=${encodeURIComponent(patientId)}` : ''
  const data = await apiJson<{ consultations: ConsultationRecord[] }>(`/api/consultations${qs}`)
  return data.consultations
}

export async function createObservation(payload: {
  id: string
  patientId: string
  consultationRequestId: string
  observationType: ObservationType
  value: Record<string, unknown>
  supersedesObservationId?: string
  deviceId: string
  clientCreatedAt: string
}): Promise<ObservationRecord> {
  const data = await apiJson<{ observation: ObservationRecord }>('/api/observations', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return data.observation
}
