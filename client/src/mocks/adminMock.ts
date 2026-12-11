import type { SyncRecordStatus } from '../components/ui'

export interface MockDoctorVerificationItem {
  id: string
  fullName: string
  qualification: string
  demoRegistrationNo: string
  status: SyncRecordStatus
}

export interface MockAuditEntry {
  id: string
  timestamp: string
  actor: string
  action: string
}

export const MOCK_DOCTOR_VERIFICATIONS: MockDoctorVerificationItem[] = [
  {
    id: 'doc-ver-1',
    fullName: 'Dr. Kavita Demo',
    qualification: 'MBBS (Fictional Demo)',
    demoRegistrationNo: 'DEMO-PB-0041',
    status: 'synced',
  },
  {
    id: 'doc-ver-2',
    fullName: 'Dr. Manpreet Demo',
    qualification: 'MBBS, MD (Fictional Demo)',
    demoRegistrationNo: 'DEMO-PB-0089',
    status: 'pending',
  },
]

export const MOCK_ADMIN_AUDIT_LOG: MockAuditEntry[] = [
  {
    id: 'aud-1',
    timestamp: '2026-12-12 04:05',
    actor: 'Demo Admin 01',
    action: 'Reviewed fictional doctor profile DEMO-PB-0041',
  },
  {
    id: 'aud-2',
    timestamp: '2026-12-12 04:12',
    actor: 'Sync Engine (Demo)',
    action: 'Flagged two-device BP observation disagreement on NBH-DEMO-103',
  },
]
