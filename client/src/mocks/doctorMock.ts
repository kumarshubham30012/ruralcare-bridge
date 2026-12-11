import type { SyncRecordStatus } from '../components/ui'

export type MockConsultMode = 'video' | 'audio' | 'text' | 'async'

export interface MockDoctorQueueCase {
  id: string
  patientName: string
  patientDemoId: string
  networkHint: string
  suggestedMode: MockConsultMode
  status: SyncRecordStatus
  vitals: string
  aiDraftSummary: string
  aiMissingFields: string[]
  aiWarningFlags: string[]
}

export const MOCK_DOCTOR_QUEUE: MockDoctorQueueCase[] = [
  {
    id: 'doc-case-1',
    patientName: 'Gurpreet Demo Patient',
    patientDemoId: 'NBH-DEMO-103',
    networkHint: 'Slow / Intermittent',
    suggestedMode: 'audio',
    status: 'needs_review',
    vitals: 'BP: 120/80 mmHg (Tablet A) & 150/100 mmHg (Tablet B) · Temp: not recorded',
    aiDraftSummary:
      'Fictional adult reporting 3 days of mild headache and dizziness. Two conflicting offline BP readings preserved for review.',
    aiMissingFields: ['Temperature not recorded', 'SpO2 reading missing'],
    aiWarningFlags: ['Two differing BP observations preserved — review both readings'],
  },
  {
    id: 'doc-case-2',
    patientName: 'Harpreet Demo Patient',
    patientDemoId: 'NBH-DEMO-102',
    networkHint: 'Offline / Store-and-forward',
    suggestedMode: 'async',
    status: 'pending',
    vitals: 'BP: 150/100 mmHg · Pulse: 90 bpm · SpO2: 97%',
    aiDraftSummary:
      'Fictional adult presenting with dry cough for 2 days. Baseline pulse and SpO2 captured.',
    aiMissingFields: ['Temperature not recorded'],
    aiWarningFlags: [],
  },
]
