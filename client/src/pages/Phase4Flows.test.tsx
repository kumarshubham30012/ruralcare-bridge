import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../auth/AuthContext'
import '../i18n'
import { PatientPage } from './PatientPage'
import { WorkerPage } from './WorkerPage'

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('Phase 4 WorkerPage and PatientPage workflows', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('WorkerPage shows emergency in-person guidance without promising response times and submits correction rows', async () => {
    const patient = {
      id: '33333333-3333-4333-8333-333333333301',
      linkedUserId: null,
      patientCode: 'NBH-DEMO-001',
      fullName: 'Simran Demo Patient',
      ageYears: 34,
      sex: 'female',
      villageLocality: 'Demo Ward 4',
      phoneNumber: null,
      preferredLanguage: 'en',
      facilityId: '11111111-1111-4111-8111-111111111101',
      createdBy: '22222222-2222-4222-8222-222222222202',
      deviceId: 'dev-1',
      revision: 1,
      clientCreatedAt: '2026-12-12T08:00:00Z',
      serverReceivedAt: '2026-12-12T08:00:00Z',
    }

    const existingConsult = {
      id: '44444444-4444-4444-8444-444444444401',
      patientId: patient.id,
      consentId: '55555555-5555-4555-8555-555555555501',
      createdBy: '22222222-2222-4222-8222-222222222202',
      status: 'awaiting_doctor_review',
      chiefComplaintSummary: 'Urgent chest discomfort',
      clientNetworkHint: null,
      emergencyWarningShown: true,
      emergencyActionRequired: true,
      simulatedAttachments: [],
      deviceId: 'dev-1',
      revision: 1,
      clientCreatedAt: '2026-12-12T08:05:00Z',
      serverReceivedAt: '2026-12-12T08:05:00Z',
      patient: {
        id: patient.id,
        patientCode: patient.patientCode,
        fullName: patient.fullName,
        villageLocality: patient.villageLocality,
      },
      observations: [
        {
          id: '66666666-6666-4666-8666-666666666601',
          patientId: patient.id,
          consultationRequestId: '44444444-4444-4444-8444-444444444401',
          observationType: 'heart_rate_bpm',
          valueJson: { bpm: 92, unit: 'bpm' },
          createdBy: '22222222-2222-4222-8222-222222222202',
          deviceId: 'dev-1',
          supersedesObservationId: null,
          revision: 1,
          clientCreatedAt: '2026-12-12T08:05:00Z',
          serverReceivedAt: '2026-12-12T08:05:00Z',
        },
      ],
    }

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockImplementation(async (input, init) => {
        const url = String(input)
        if (url.startsWith('/api/patients?') || url === '/api/patients') {
          return jsonResponse({ patients: [patient] })
        }
        if (url === `/api/patients/${patient.id}`) {
          return jsonResponse({
            patient,
            latestConsent: {
              id: '55555555-5555-4555-8555-555555555501',
              patientId: patient.id,
              consentVersion: 'v1.0',
              consentGiven: true,
              assistedByUserId: '22222222-2222-4222-8222-222222222202',
              noticeLanguage: 'en',
              createdBy: '22222222-2222-4222-8222-222222222202',
              deviceId: 'dev-1',
              revision: 1,
              clientCreatedAt: '2026-12-12T08:00:00Z',
              serverReceivedAt: '2026-12-12T08:00:00Z',
            },
          })
        }
        if (url.startsWith('/api/consultations')) {
          return jsonResponse({ consultations: [existingConsult] })
        }
        if (url === '/api/observations' && init?.method === 'POST') {
          return jsonResponse({ observation: existingConsult.observations[0] }, 201)
        }
        return jsonResponse({}, 404)
      })

    render(
      <MemoryRouter>
        <AuthProvider skipInitialFetch>
          <WorkerPage />
        </AuthProvider>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getAllByText(/Simran Demo Patient \(NBH-DEMO-001\)/i).length).toBeGreaterThan(0)
    })

    // Emergency-flagged request appears in dedicated section with in-person care instruction
    expect(screen.getByText('Emergency in-person care flagged')).toBeInTheDocument()
    expect(
      screen.getByText(/Arrange immediate in-person care at the nearest hospital/i),
    ).toBeInTheDocument()
    expect(screen.queryByText(/minutes|hours response/i)).not.toBeInTheDocument()

    // Select patient to reveal consent & intake form and verify emergency toggle alert
    fireEvent.click(screen.getByRole('button', { name: /Simran Demo Patient/i }))
    await waitFor(() => {
      expect(screen.getByText(/New consultation intake/i)).toBeInTheDocument()
    })

    const emergencyCheckbox = screen.getByLabelText(/Emergency flag/i)
    fireEvent.click(emergencyCheckbox)
    expect(screen.getByRole('alert')).toHaveTextContent(/Do not treat this as a normal asynchronous/i)

    // Test observation correction appends a new row via supersedesObservationId
    fireEvent.click(screen.getByRole('button', { name: 'Add correction' }))
    fireEvent.change(screen.getByLabelText(/Corrected heart_rate_bpm/i), {
      target: { value: '96' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save Correction Row' }))

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/observations',
        expect.objectContaining({ method: 'POST' }),
      )
    })
  })

  it('PatientPage offers self-registration when unlinked and shows profile, plain-language explanation, and Demo data preview when linked', async () => {
    const patient = {
      id: '33333333-3333-4333-8333-333333333301',
      linkedUserId: '22222222-2222-4222-8222-222222222206',
      patientCode: 'NBH-DEMO-001',
      fullName: 'Simran Demo Patient',
      ageYears: 34,
      sex: 'female',
      villageLocality: 'Demo Ward 4',
      phoneNumber: null,
      preferredLanguage: 'en',
      facilityId: null,
      createdBy: '22222222-2222-4222-8222-222222222206',
      deviceId: 'dev-1',
      revision: 1,
      clientCreatedAt: '2026-12-12T08:00:00Z',
      serverReceivedAt: '2026-12-12T08:00:00Z',
    }

    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ patients: [] }))
      .mockResolvedValueOnce(jsonResponse({ patient }, 201))
      .mockResolvedValueOnce(jsonResponse({ patients: [patient] }))
      .mockResolvedValueOnce(jsonResponse({ patient, latestConsent: null }))
      .mockResolvedValueOnce(jsonResponse({ consultations: [] }))

    render(
      <MemoryRouter>
        <AuthProvider skipInitialFetch>
          <PatientPage />
        </AuthProvider>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByText(/Complete your fictional patient profile/i)).toBeInTheDocument()
    })

    fireEvent.change(screen.getByLabelText('Full name (fictional)'), {
      target: { value: 'Simran Demo Patient' },
    })
    fireEvent.change(screen.getByLabelText('Age (years)'), { target: { value: '34' } })
    fireEvent.change(screen.getByLabelText('Village or ward (fictional)'), {
      target: { value: 'Demo Ward 4' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Save My Profile' }))

    await waitFor(() => {
      expect(screen.getByText('Your profile')).toBeInTheDocument()
    })

    expect(screen.getByText(/How your consultation request works/i)).toBeInTheDocument()
    expect(screen.getByText('Demo data')).toBeInTheDocument()
  })
})
