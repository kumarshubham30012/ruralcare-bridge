import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../auth/AuthContext'
import '../i18n'
import { DoctorPage } from './DoctorPage'

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('Phase 5 DoctorPage workflows', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  function buildCaseDetail(overrides?: {
    status?: 'awaiting_doctor_review' | 'in_consultation' | 'completed' | 'cancelled'
    selectedMode?: 'video' | 'audio' | 'text' | 'asynchronous' | null
    simulatedSessionStatus?:
      | 'not_started'
      | 'simulated_connected'
      | 'simulated_on_hold'
      | 'simulated_ended'
  }) {
    const consultId = '44444444-4444-4444-8444-444444444401'
    const patientId = '33333333-3333-4333-8333-333333333301'
    return {
      simulatedLabel: 'SIMULATED SESSION — NO LIVE MEDIA',
      consultation: {
        id: consultId,
        patientId,
        consentId: '55555555-5555-4555-8555-555555555501',
        assignedDoctorId: overrides?.status === 'in_consultation' ? 'doc-1' : null,
        status: overrides?.status ?? 'awaiting_doctor_review',
        chiefComplaintSummary: 'Fever and mild cough',
        clientNetworkHint: 'offline',
        suggestedMode: 'asynchronous',
        selectedMode: overrides?.selectedMode ?? null,
        modeSelectedByDoctorId: null,
        modeSelectedAt: null,
        simulatedSessionStatus: overrides?.simulatedSessionStatus ?? 'not_started',
        rejectedByDoctorId: null,
        rejectionReason: null,
        rejectedAt: null,
        emergencyWarningShown: false,
        simulatedAttachments: [
          { filename: 'demo-report.pdf', type: 'application/pdf', size: 4096, simulated: true },
        ],
        revision: 1,
        clientCreatedAt: '2026-12-12T08:00:00Z',
        serverReceivedAt: '2026-12-12T08:01:00Z',
      },
      patient: {
        id: patientId,
        patientCode: 'NBH-DEMO-001',
        fullName: 'Simran Demo Patient',
        ageYears: 34,
        sex: 'female',
        villageLocality: 'Demo Ward 4',
        phoneNumber: null,
        preferredLanguage: 'en',
        clientCreatedAt: '2026-12-10T08:00:00Z',
      },
      latestConsent: {
        id: '55555555-5555-4555-8555-555555555501',
        consentVersion: 'v1.0-prototype',
        consentGiven: true,
        noticeLanguage: 'en',
        clientCreatedAt: '2026-12-12T07:55:00Z',
      },
      observations: [
        {
          id: '66666666-6666-4666-8666-666666666601',
          patientId,
          consultationRequestId: consultId,
          observationType: 'blood_pressure',
          valueJson: { systolic: 118, diastolic: 78, unit: 'mmHg' },
          createdBy: 'worker-1',
          deviceId: 'worker-dev-1',
          supersedesObservationId: null,
          revision: 1,
          clientCreatedAt: '2026-12-12T08:00:00Z',
          serverReceivedAt: '2026-12-12T08:01:00Z',
          recordedBy: { id: 'worker-1', displayName: 'Asha Demo Worker 01', role: 'health_worker' },
        },
      ],
      patientHistory: [
        {
          id: '44444444-4444-4444-8444-444444444400',
          status: 'completed',
          chiefComplaintSummary: 'Prior mild headache',
          selectedMode: 'text',
          clientCreatedAt: '2026-12-01T08:00:00Z',
          serverReceivedAt: '2026-12-01T08:01:00Z',
          observations: [],
          doctorNote: {
            id: 'note-prior-1',
            doctorId: 'doc-1',
            assessmentNotes: 'Resolved prior demo visit',
            adviceAndPrescription: 'Rest',
            finalizedAt: '2026-12-01T09:00:00Z',
          },
          demoPrescription: null,
        },
      ],
      doctorNote: null,
      demoPrescription: null,
      messages: [],
    }
  }

  it('displays queue, patient history, observations, attachments, availability toggle, and lets doctor choose any mode despite offline hint', async () => {
    let currentDetail = buildCaseDetail()
    const consultId = currentDetail.consultation.id

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = String(input)
        const method = init?.method ?? 'GET'

        if (url === '/api/doctor/availability' && method === 'GET') {
          return jsonResponse({
            availabilityStatus: 'available',
            availabilityUpdatedAt: '2026-12-12T08:00:00Z',
          })
        }
        if (url === '/api/doctor/availability' && method === 'PATCH') {
          return jsonResponse({
            availabilityStatus: 'busy',
            availabilityUpdatedAt: '2026-12-12T09:00:00Z',
          })
        }
        if (url.startsWith('/api/doctor/queue')) {
          return jsonResponse({
            queue: [
              {
                id: consultId,
                patientId: currentDetail.patient.id,
                assignedDoctorId: currentDetail.consultation.assignedDoctorId,
                status: currentDetail.consultation.status,
                chiefComplaintSummary: currentDetail.consultation.chiefComplaintSummary,
                clientNetworkHint: 'offline',
                suggestedMode: 'asynchronous',
                selectedMode: currentDetail.consultation.selectedMode,
                simulatedSessionStatus: currentDetail.consultation.simulatedSessionStatus,
                emergencyWarningShown: false,
                simulatedAttachments: currentDetail.consultation.simulatedAttachments,
                rejectionReason: null,
                revision: 1,
                clientCreatedAt: '2026-12-12T08:00:00Z',
                serverReceivedAt: '2026-12-12T08:01:00Z',
                patient: {
                  id: currentDetail.patient.id,
                  patientCode: currentDetail.patient.patientCode,
                  fullName: currentDetail.patient.fullName,
                  ageYears: 34,
                  sex: 'female',
                  villageLocality: 'Demo Ward 4',
                  preferredLanguage: 'en',
                },
                observationCount: 1,
                hasDoctorNote: false,
                hasDemoPrescription: false,
              },
            ],
          })
        }
        if (url === `/api/doctor/consultations/${consultId}` && method === 'GET') {
          return jsonResponse(currentDetail)
        }
        if (url === `/api/doctor/consultations/${consultId}/accept` && method === 'POST') {
          currentDetail = buildCaseDetail({ status: 'in_consultation' })
          return jsonResponse({ consultation: currentDetail.consultation })
        }
        if (url === `/api/doctor/consultations/${consultId}/mode` && method === 'PATCH') {
          currentDetail = buildCaseDetail({ status: 'in_consultation', selectedMode: 'video' })
          return jsonResponse({ consultation: currentDetail.consultation })
        }
        if (url === `/api/doctor/consultations/${consultId}/session-status` && method === 'PATCH') {
          currentDetail = buildCaseDetail({
            status: 'in_consultation',
            selectedMode: 'video',
            simulatedSessionStatus: 'simulated_connected',
          })
          return jsonResponse({
            simulatedLabel: 'SIMULATED SESSION — NO LIVE MEDIA',
            consultation: currentDetail.consultation,
          })
        }
        return jsonResponse({}, 404)
      })

    render(
      <MemoryRouter>
        <AuthProvider skipInitialFetch>
          <DoctorPage />
        </AuthProvider>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: /Case: Simran Demo Patient \(NBH-DEMO-001\)/ }),
      ).toBeInTheDocument()
      expect(screen.getByText(/Prior mild headache/)).toBeInTheDocument()
    })

    // Patient history, vitals, simulated attachments, no AI drafts
    expect(screen.getAllByText(/Blood Pressure: 118\/78 mmHg/).length).toBeGreaterThan(0)
    expect(screen.getByText(/demo-report\.pdf/)).toBeInTheDocument()
    expect(screen.queryByText(/DRAFT — AI Assistant/i)).not.toBeInTheDocument()

    // Availability toggle
    fireEvent.click(screen.getByRole('button', { name: 'Busy' }))
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/doctor/availability',
        expect.objectContaining({ method: 'PATCH' }),
      )
    })

    // Accept consultation
    fireEvent.click(screen.getByRole('button', { name: 'Accept Consultation' }))
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        `/api/doctor/consultations/${consultId}/accept`,
        expect.objectContaining({ method: 'POST' }),
      )
    })

    // Doctor chooses Video even though client network hint is 'offline'
    const videoButton = screen.getByRole('button', { name: 'Video (Simulated)' })
    expect(videoButton).not.toBeDisabled()
    fireEvent.click(videoButton)
    await waitFor(() => {
      expect(screen.getByTestId('simulated-media-preview')).toBeInTheDocument()
    })
    expect(screen.getByText(/SIMULATED VIDEO VIEWPORT/i)).toBeInTheDocument()

    // Start simulated session
    fireEvent.click(screen.getByRole('button', { name: 'Start Simulated Session' }))
    await waitFor(() => {
      expect(screen.getByText('SIMULATED Connected')).toBeInTheDocument()
    })
  })

  it('submits clinical notes and DEMO prescription with blank initial inputs (no dosage suggestions)', async () => {
    const activeDetail = buildCaseDetail({ status: 'in_consultation', selectedMode: 'text' })
    const consultId = activeDetail.consultation.id

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = String(input)
        const method = init?.method ?? 'GET'
        if (url === '/api/doctor/availability') {
          return jsonResponse({ availabilityStatus: 'available', availabilityUpdatedAt: null })
        }
        if (url.startsWith('/api/doctor/queue')) {
          return jsonResponse({
            queue: [
              {
                id: consultId,
                patientId: activeDetail.patient.id,
                assignedDoctorId: 'doc-1',
                status: 'in_consultation',
                chiefComplaintSummary: activeDetail.consultation.chiefComplaintSummary,
                clientNetworkHint: 'slow',
                suggestedMode: 'text',
                selectedMode: 'text',
                simulatedSessionStatus: 'not_started',
                emergencyWarningShown: false,
                simulatedAttachments: [],
                rejectionReason: null,
                revision: 1,
                clientCreatedAt: '2026-12-12T08:00:00Z',
                serverReceivedAt: '2026-12-12T08:01:00Z',
                patient: {
                  id: activeDetail.patient.id,
                  patientCode: 'NBH-DEMO-001',
                  fullName: 'Simran Demo Patient',
                  ageYears: 34,
                  sex: 'female',
                  villageLocality: 'Demo Ward 4',
                  preferredLanguage: 'en',
                },
                observationCount: 1,
                hasDoctorNote: false,
                hasDemoPrescription: false,
              },
            ],
          })
        }
        if (url === `/api/doctor/consultations/${consultId}` && method === 'GET') {
          return jsonResponse(activeDetail)
        }
        if (url === `/api/doctor/consultations/${consultId}/notes` && method === 'POST') {
          return jsonResponse(
            {
              doctorNote: {
                id: 'note-1',
                consultationRequestId: consultId,
                doctorId: 'doc-1',
                assessmentNotes: 'Doctor demo assessment',
                adviceAndPrescription: 'Rest and fluids',
                isSimulatedSession: true,
                revision: 1,
                finalizedAt: '2026-12-12T09:00:00Z',
                updatedAtServer: '2026-12-12T09:00:00Z',
              },
            },
            201,
          )
        }
        if (url === `/api/doctor/consultations/${consultId}/prescription` && method === 'POST') {
          return jsonResponse(
            {
              demoPrescription: {
                id: 'rx-1',
                consultationRequestId: consultId,
                patientId: activeDetail.patient.id,
                doctorId: 'doc-1',
                isDemo: true,
                demoLabel: 'DEMO — Fictional prototype prescription only. Not valid for dispensing.',
                medicationsJson: [
                  {
                    medicationName: 'Demo Syrup',
                    strengthText: '5ml',
                    instructionsText: 'Evening',
                    durationText: '3 days',
                  },
                ],
                generalAdvice: 'Return if worse',
                revision: 1,
                createdAtServer: '2026-12-12T09:01:00Z',
                updatedAtServer: '2026-12-12T09:01:00Z',
              },
            },
            201,
          )
        }
        return jsonResponse({}, 404)
      })

    render(
      <MemoryRouter>
        <AuthProvider skipInitialFetch>
          <DoctorPage />
        </AuthProvider>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByLabelText('Doctor clinical assessment notes')).toBeInTheDocument()
    })

    // Verify DEMO prescription fields start completely blank (no dosage suggestions)
    expect(screen.getByText(/DEMO PRESCRIPTION — NOT VALID FOR DISPENSING/i)).toBeInTheDocument()
    expect((screen.getByLabelText('Medication name (fictional demo)') as HTMLInputElement).value).toBe(
      '',
    )
    expect(
      (screen.getByLabelText('Strength / dose (doctor entered)') as HTMLInputElement).value,
    ).toBe('')

    fireEvent.change(screen.getByLabelText('Doctor clinical assessment notes'), {
      target: { value: 'Doctor demo assessment' },
    })
    fireEvent.change(screen.getByLabelText('Plain-language clinical advice'), {
      target: { value: 'Rest and fluids' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save Clinical Note' }))

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        `/api/doctor/consultations/${consultId}/notes`,
        expect.objectContaining({ method: 'POST' }),
      )
    })

    fireEvent.change(screen.getByLabelText('Medication name (fictional demo)'), {
      target: { value: 'Demo Syrup' },
    })
    fireEvent.change(screen.getByLabelText('Instructions (doctor entered)'), {
      target: { value: 'Evening' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save DEMO Prescription' }))

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        `/api/doctor/consultations/${consultId}/prescription`,
        expect.objectContaining({ method: 'POST' }),
      )
    })
  })
})
