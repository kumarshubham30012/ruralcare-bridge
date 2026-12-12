import type { UserRole } from './authApi'
import type { ReferralStatus } from './phase6Api'

export interface AdminFacilityRecord {
  id: string
  name: string
  facilityType: string
  locality: string
  isDemo: boolean
  createdAt: string
  userCount: number
  patientCount: number
}

export interface AdminUserRecord {
  id: string
  username: string
  role: UserRole
  approvalStatus: 'pending' | 'approved' | 'rejected'
  displayName: string
  facilityId: string | null
  isActive: boolean
  createdAt: string
  facility: {
    id: string
    name: string
    facilityType: string
    locality: string
  } | null
  doctorProfile: {
    fullName: string
    qualification: string
    registrationNumber: string
    registrationCouncil: string
    verificationStatus: 'pending' | 'verified' | 'rejected'
    isDemoCredential: boolean
    reviewedAt: string | null
    reviewNotes: string | null
  } | null
}

export interface AdminMonitoringSummary {
  consultations: {
    pending: number
    awaitingDoctorReview: number
    inConsultation: number
    completed: number
    referred: number
    cancelled: number
    total: number
  }
  referralsByStatus: Record<ReferralStatus, number>
  followUps: {
    scheduledUpcoming: number
    missedComputed: number
    completed: number
    total: number
  }
}

export interface AdminAuditLogRecord {
  id: string
  actorUserId: string | null
  actorRole: string | null
  action: string
  targetType: string | null
  targetId: string | null
  createdAt: string
}

async function adminApiJson<T>(url: string, init?: RequestInit): Promise<T> {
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

export async function listAdminUsers(params?: {
  role?: UserRole
  approvalStatus?: 'pending' | 'approved' | 'rejected'
}): Promise<{ disclaimer: string; users: AdminUserRecord[] }> {
  const qs = new URLSearchParams()
  if (params?.role) qs.set('role', params.role)
  if (params?.approvalStatus) qs.set('approvalStatus', params.approvalStatus)
  const q = qs.toString()
  return adminApiJson(`/api/admin/users${q ? `?${q}` : ''}`)
}

export async function verifyAdminDoctor(
  userId: string,
  decision: 'verified' | 'rejected',
  reviewNotes?: string,
): Promise<void> {
  await adminApiJson(`/api/admin/doctors/${encodeURIComponent(userId)}/verify`, {
    method: 'PATCH',
    body: JSON.stringify({ decision, ...(reviewNotes ? { reviewNotes } : {}) }),
  })
}

export async function verifyAdminWorker(
  userId: string,
  decision: 'approved' | 'rejected',
  facilityId?: string,
): Promise<void> {
  await adminApiJson(`/api/admin/workers/${encodeURIComponent(userId)}/verify`, {
    method: 'PATCH',
    body: JSON.stringify({ decision, ...(facilityId ? { facilityId } : {}) }),
  })
}

export async function updateAdminUserStatus(userId: string, isActive: boolean): Promise<void> {
  await adminApiJson(`/api/admin/users/${encodeURIComponent(userId)}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ isActive }),
  })
}

export async function listAdminFacilities(): Promise<AdminFacilityRecord[]> {
  const data = await adminApiJson<{ facilities: AdminFacilityRecord[] }>('/api/admin/facilities')
  return data.facilities
}

export async function createAdminFacility(payload: {
  name: string
  facilityType: string
  locality: string
}): Promise<AdminFacilityRecord> {
  const data = await adminApiJson<{ facility: AdminFacilityRecord }>('/api/admin/facilities', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
  return data.facility
}

export async function getAdminMonitoring(): Promise<AdminMonitoringSummary> {
  return adminApiJson('/api/admin/monitoring')
}

export async function listAdminAuditLogs(filters?: {
  actorUserId?: string
  action?: string
  from?: string
  to?: string
}): Promise<AdminAuditLogRecord[]> {
  const qs = new URLSearchParams()
  if (filters?.actorUserId?.trim()) qs.set('actorUserId', filters.actorUserId.trim())
  if (filters?.action?.trim()) qs.set('action', filters.action.trim())
  if (filters?.from?.trim()) qs.set('from', filters.from.trim())
  if (filters?.to?.trim()) qs.set('to', filters.to.trim())
  const q = qs.toString()
  const data = await adminApiJson<{ auditLogs: AdminAuditLogRecord[] }>(
    `/api/admin/audit-logs${q ? `?${q}` : ''}`,
  )
  return data.auditLogs
}
