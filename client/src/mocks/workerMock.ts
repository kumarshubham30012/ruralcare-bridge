import type { SyncRecordStatus } from '../components/ui'

export interface MockWorkerQueueItem {
  id: string
  patientDemoId: string
  patientName: string
  consentRecorded: boolean
  vitalsSummary: string
  syncStatus: SyncRecordStatus
  facilityLabel: string
}

export interface MockObservationDisagreement {
  id: string
  patientName: string
  readingA: string
  readingB: string
  deviceALabel: string
  deviceBLabel: string
  status: SyncRecordStatus
}

export const MOCK_WORKER_QUEUE: MockWorkerQueueItem[] = [
  {
    id: 'wq-1',
    patientDemoId: 'NBH-DEMO-101',
    patientName: 'Simran Demo Patient',
    consentRecorded: true,
    vitalsSummary: 'Temp 37.8 C · SpO2 98% · Pulse 84 bpm',
    syncStatus: 'synced',
    facilityLabel: 'Demo Sub-Centre Alpha',
  },
  {
    id: 'wq-2',
    patientDemoId: 'NBH-DEMO-102',
    patientName: 'Harpreet Demo Patient',
    consentRecorded: true,
    vitalsSummary: 'BP 150/100 mmHg · Pulse 90 bpm',
    syncStatus: 'pending',
    facilityLabel: 'Demo Sub-Centre Alpha',
  },
  {
    id: 'wq-3',
    patientDemoId: 'NBH-DEMO-103',
    patientName: 'Gurpreet Demo Patient',
    consentRecorded: true,
    vitalsSummary: 'BP 120/80 mmHg & 150/100 mmHg',
    syncStatus: 'needs_review',
    facilityLabel: 'Demo Mobile Kit B',
  },
]

export const MOCK_WORKER_DISAGREEMENTS: MockObservationDisagreement[] = [
  {
    id: 'dis-1',
    patientName: 'Gurpreet Demo Patient (NBH-DEMO-103)',
    readingA: '120/80 mmHg (10:05)',
    readingB: '150/100 mmHg (10:12)',
    deviceALabel: 'Demo Tablet A',
    deviceBLabel: 'Demo Tablet B',
    status: 'needs_review',
  },
]
