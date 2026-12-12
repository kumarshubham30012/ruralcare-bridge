import type { ConsultationRecord } from './phase4Api'

export type ReferralFacilityType = 'CHC' | 'District_Hospital' | 'PHC' | 'Emergency'

export type ReferralStatus =
  | 'created'
  | 'awaiting_acceptance'
  | 'accepted'
  | 'appointment_scheduled'
  | 'patient_attended'
  | 'feedback_pending'
  | 'feedback_received'
  | 'closed'

export interface ReferralStatusHistoryItem {
  id: string
  referralId: string
  fromStatus: ReferralStatus | null
  toStatus: ReferralStatus
  changedByUserId: string
  changedByRole: string
  changedByName: string | null
  note: string | null
  changedAtServer: string
}

export interface ReferralRecord {
  id: string
  consultationRequestId: string
  patientId: string
  createdBy: string
  targetFacilityType: ReferralFacilityType
  targetFacilityName: string
  reasonCategory: string
  clinicalSummary: string
  status: ReferralStatus
  plainLanguageStatus: string
  allowedNextTransitions: ReferralStatus[]
  appointmentDate: string | null
  feedbackNotes: string | null
  revision: number
  clientCreatedAt: string
  serverReceivedAt: string
  updatedAtServer: string
  patient?: {
    id: string
    patientCode: string
    fullName: string
    villageLocality: string
  }
  statusHistory?: ReferralStatusHistoryItem[]
}

export type ComputedFollowUpStatus = 'scheduled' | 'missed' | 'completed' | 'rescheduled'

export interface FollowUpRecord {
  id: string
  consultationRequestId: string
  patientId: string
  createdBy: string
  scheduledDate: string
  instructions: string
  status: 'scheduled' | 'completed' | 'missed' | 'rescheduled'
  computedStatus: ComputedFollowUpStatus
  plainLanguageStatus: string
  revision: number
  clientCreatedAt: string
  serverReceivedAt: string
  updatedAtServer: string
  patient?: {
    id: string
    patientCode: string
    fullName: string
    villageLocality: string
  }
}

export interface InAppNotificationRecord {
  id: string
  eventType: string
  title: string
  plainMessage: string
  entityType: string
  entityId: string
  isRead: boolean
  readAt: string | null
  createdAtServer: string
}

export interface WorkerOperationsResponse {
  pendingConsultations: ConsultationRecord[]
  missedFollowUps: FollowUpRecord[]
  referralsAwaitingFeedback: ReferralRecord[]
  counts: {
    pendingConsultations: number
    missedFollowUps: number
    referralsAwaitingFeedback: number
  }
}

async function phase6Json<T>(url: string, init?: RequestInit): Promise<T> {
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

export async function createReferral(payload: {
  consultationRequestId: string
  targetFacilityType: ReferralFacilityType
  targetFacilityName: string
  reasonCategory: string
  clinicalSummary: string
}): Promise<ReferralRecord> {
  const data = await phase6Json<{ referral: ReferralRecord }>('/api/referrals', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return data.referral
}

export async function listReferrals(params?: {
  patientId?: string
  status?: ReferralStatus
}): Promise<ReferralRecord[]> {
  const search = new URLSearchParams()
  if (params?.patientId) search.set('patientId', params.patientId)
  if (params?.status) search.set('status', params.status)
  const qs = search.toString()
  const data = await phase6Json<{ referrals: ReferralRecord[] }>(
    `/api/referrals${qs ? `?${qs}` : ''}`,
  )
  return data.referrals
}

export async function transitionReferral(
  referralId: string,
  payload: {
    toStatus: ReferralStatus
    note?: string
    appointmentDate?: string
    feedbackNotes?: string
  },
): Promise<ReferralRecord> {
  const data = await phase6Json<{ referral: ReferralRecord }>(
    `/api/referrals/${encodeURIComponent(referralId)}/transition`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  )
  return data.referral
}

export async function scheduleFollowUp(payload: {
  consultationRequestId: string
  scheduledDate: string
  instructions: string
}): Promise<FollowUpRecord> {
  const data = await phase6Json<{ followUp: FollowUpRecord }>('/api/follow-ups', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return data.followUp
}

export async function listFollowUps(params?: {
  patientId?: string
  filter?: 'all' | 'upcoming' | 'missed' | 'completed'
}): Promise<FollowUpRecord[]> {
  const search = new URLSearchParams()
  if (params?.patientId) search.set('patientId', params.patientId)
  if (params?.filter) search.set('filter', params.filter)
  const qs = search.toString()
  const data = await phase6Json<{ followUps: FollowUpRecord[] }>(
    `/api/follow-ups${qs ? `?${qs}` : ''}`,
  )
  return data.followUps
}

export async function completeFollowUp(followUpId: string): Promise<FollowUpRecord> {
  const data = await phase6Json<{ followUp: FollowUpRecord }>(
    `/api/follow-ups/${encodeURIComponent(followUpId)}/complete`,
    { method: 'PATCH' },
  )
  return data.followUp
}

export async function listNotifications(unreadOnly = false): Promise<{
  unreadCount: number
  notifications: InAppNotificationRecord[]
}> {
  const qs = unreadOnly ? '?unreadOnly=true' : ''
  return phase6Json(`/api/notifications${qs}`)
}

export async function markNotificationRead(
  notificationId: string,
  isRead: boolean,
): Promise<InAppNotificationRecord> {
  const data = await phase6Json<{ notification: InAppNotificationRecord }>(
    `/api/notifications/${encodeURIComponent(notificationId)}/read`,
    {
      method: 'PATCH',
      body: JSON.stringify({ isRead }),
    },
  )
  return data.notification
}

export async function markAllNotificationsRead(): Promise<number> {
  const data = await phase6Json<{ markedCount: number }>('/api/notifications/mark-all-read', {
    method: 'POST',
  })
  return data.markedCount
}

export async function getWorkerOperations(): Promise<WorkerOperationsResponse> {
  return phase6Json('/api/worker/operations')
}
