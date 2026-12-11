import type { SyncRecordStatus } from '../components/ui'

export interface MockPatientConsultation {
  id: string
  dateLabel: string
  doctorName: string
  mode: string
  syncStatus: SyncRecordStatus
  doctorApprovedAdvice: string
  referralSummary: string
}

export interface MockFollowUpReminder {
  id: string
  dueDate: string
  clinicLabel: string
  note: string
}

export const MOCK_PATIENT_PROFILE = {
  demoId: 'NBH-DEMO-101',
  displayName: 'Simran Demo Patient',
  locality: 'Demo Ward 4, Nabha Area',
}

export const MOCK_PATIENT_CONSULTATIONS: MockPatientConsultation[] = [
  {
    id: 'consult-demo-1',
    dateLabel: '10 Dec 2026',
    doctorName: 'Dr. Kavita Demo (Fictional RMP)',
    mode: 'Audio (Simulated)',
    syncStatus: 'synced',
    doctorApprovedAdvice:
      'Rest, oral hydration, and monitor temperature twice daily. Return for in-person check if symptoms worsen.',
    referralSummary: 'None required',
  },
  {
    id: 'consult-demo-2',
    dateLabel: '12 Dec 2026',
    doctorName: 'Pending doctor review',
    mode: 'Asynchronous',
    syncStatus: 'pending',
    doctorApprovedAdvice: 'Awaiting doctor-approved clinical note.',
    referralSummary: 'Demo Sub-Centre Alpha follow-up review',
  },
]

export const MOCK_PATIENT_FOLLOW_UPS: MockFollowUpReminder[] = [
  {
    id: 'fu-demo-1',
    dueDate: '15 Dec 2026',
    clinicLabel: 'Demo Sub-Centre Alpha (Fictional)',
    note: 'In-person blood pressure re-check with health worker.',
  },
]
