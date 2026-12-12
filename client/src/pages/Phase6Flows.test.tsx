import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../auth/AuthContext'
import {
  NOTIFICATION_POLL_INTERVAL_MS,
  NotificationBell,
} from '../components/NotificationBell'
import '../i18n'
import { DoctorPage } from './DoctorPage'
import { PatientPage } from './PatientPage'
import { WorkerPage } from './WorkerPage'

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('Phase 6 notifications, referrals, follow-ups, and worker operations UI', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('NotificationBell polls every 30 seconds and toggles read/unread state', async () => {
    vi.useFakeTimers()
    expect(NOTIFICATION_POLL_INTERVAL_MS).toBe(30_000)

    let pollCount = 0
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (url.startsWith('/api/notifications') && method === 'GET') {
        pollCount += 1
        return jsonResponse({
          unreadCount: pollCount === 1 ? 1 : 2,
          notifications: [
            {
              id: 'notif-1',
              eventType: 'REFERRAL_CREATED',
              title: 'New referral created',
              plainMessage: 'A referral to Demo District Hospital was created.',
              entityType: 'referral',
              entityId: 'ref-1',
              isRead: false,
              readAt: null,
              createdAtServer: '2026-12-12T09:00:00Z',
            },
          ],
        })
      }
      if (url === '/api/notifications/notif-1/read' && method === 'PATCH') {
        return jsonResponse({
          notification: {
            id: 'notif-1',
            eventType: 'REFERRAL_CREATED',
            title: 'New referral created',
            plainMessage: 'A referral to Demo District Hospital was created.',
            entityType: 'referral',
            entityId: 'ref-1',
            isRead: true,
            readAt: '2026-12-12T09:01:00Z',
            createdAtServer: '2026-12-12T09:00:00Z',
          },
        })
      }
      return jsonResponse({}, 404)
    })

    render(
      <MemoryRouter>
        <AuthProvider
          initialUser={{
            id: 'u-1',
            username: 'demo.patient.1',
            role: 'patient',
            approvalStatus: 'approved',
            displayName: 'Simran Demo Patient',
            facilityId: null,
            doctorVerificationStatus: null,
          }}
        >
          <NotificationBell />
        </AuthProvider>
      </MemoryRouter>,
    )

    // Initial fetch on mount
    await act(async () => {
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(pollCount).toBe(1)
    expect(screen.getByTestId('notification-unread-badge')).toHaveTextContent('1')

    // Advance 30s -> triggers second poll
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000)
    })
    expect(pollCount).toBe(2)
    expect(screen.getByTestId('notification-unread-badge')).toHaveTextContent('2')

    // Open notification panel and mark item read
    fireEvent.click(screen.getByRole('button', { name: /Notifications/i }))
    expect(screen.getByText(/no SMS, WhatsApp, or email/i)).toBeInTheDocument()

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Mark read' }))
      await Promise.resolve()
      await Promise.resolve()
    })
    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/notifications/notif-1/read',
      expect.objectContaining({ method: 'PATCH' }),
    )
    expect(screen.getByText('Read')).toBeInTheDocument()
  })

  it('WorkerPage renders operations overview and plain-language referral status transitions', async () => {
    const sampleReferral = {
      id: '77777777-7777-4777-8777-777777777701',
      consultationRequestId: '44444444-4444-4444-8444-444444444401',
      patientId: '33333333-3333-4333-8333-333333333301',
      createdBy: 'doc-1',
      targetFacilityType: 'District_Hospital',
      targetFacilityName: 'Demo District Hospital Nabha',
      reasonCategory: 'specialist_review',
      clinicalSummary: 'Needs specialist review in demo clinic.',
      status: 'feedback_pending',
      plainLanguageStatus: 'Waiting for feedback notes from the referral clinic.',
      allowedNextTransitions: [],
      appointmentDate: '2026-12-20',
      feedbackNotes: null,
      revision: 1,
      clientCreatedAt: '2026-12-12T08:00:00Z',
      serverReceivedAt: '2026-12-12T08:00:00Z',
      updatedAtServer: '2026-12-12T08:00:00Z',
      patient: {
        id: '33333333-3333-4333-8333-333333333301',
        patientCode: 'NBH-DEMO-001',
        fullName: 'Simran Demo Patient',
        villageLocality: 'Demo Ward 4',
      },
      statusHistory: [],
    }

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = String(input)
      if (url.startsWith('/api/patients')) return jsonResponse({ patients: [] })
      if (url.startsWith('/api/consultations')) return jsonResponse({ consultations: [] })
      if (url === '/api/worker/operations') {
        return jsonResponse({
          pendingConsultations: [],
          missedFollowUps: [
            {
              id: 'fu-missed-1',
              consultationRequestId: '44444444-4444-4444-8444-444444444401',
              patientId: '33333333-3333-4333-8333-333333333301',
              createdBy: 'doc-1',
              scheduledDate: '2024-01-10',
              instructions: 'Check BP',
              status: 'scheduled',
              computedStatus: 'missed',
              plainLanguageStatus: 'Follow-up planned for 2024-01-10 was missed.',
              revision: 1,
              clientCreatedAt: '2024-01-01T08:00:00Z',
              serverReceivedAt: '2024-01-01T08:00:00Z',
              updatedAtServer: '2024-01-01T08:00:00Z',
              patient: sampleReferral.patient,
            },
          ],
          referralsAwaitingFeedback: [sampleReferral],
          counts: {
            pendingConsultations: 2,
            missedFollowUps: 1,
            referralsAwaitingFeedback: 1,
          },
        })
      }
      if (url.startsWith('/api/referrals')) return jsonResponse({ referrals: [sampleReferral] })
      if (url.startsWith('/api/follow-ups')) return jsonResponse({ followUps: [] })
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
      expect(screen.getByText('Worker Operations Overview')).toBeInTheDocument()
      expect(screen.getByText('Pending Consultations')).toBeInTheDocument()
    })

    expect(screen.getAllByText(/Follow-up planned for 2024-01-10 was missed\./).length).toBeGreaterThan(0)
    expect(
      screen.getAllByText(/Waiting for feedback notes from the referral clinic\./).length,
    ).toBeGreaterThan(0)
  })

  it('PatientPage shows plain-language referral and computed missed follow-up statuses and lets patient confirm attendance', async () => {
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
      facilityId: '11111111-1111-4111-8111-111111111101',
      createdBy: 'worker-1',
      deviceId: 'dev-1',
      revision: 1,
      clientCreatedAt: '2026-12-12T08:00:00Z',
      serverReceivedAt: '2026-12-12T08:00:00Z',
    }
    const referralId = '77777777-7777-4777-8777-777777777701'

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      const method = init?.method ?? 'GET'
      if (url === '/api/patients') return jsonResponse({ patients: [patient] })
      if (url === `/api/patients/${patient.id}`) {
        return jsonResponse({ patient, latestConsent: null })
      }
      if (url.startsWith('/api/consultations')) return jsonResponse({ consultations: [] })
      if (url.startsWith('/api/referrals') && method === 'GET') {
        return jsonResponse({
          referrals: [
            {
              id: referralId,
              consultationRequestId: '44444444-4444-4444-8444-444444444401',
              patientId: patient.id,
              createdBy: 'doc-1',
              targetFacilityType: 'District_Hospital',
              targetFacilityName: 'Demo District Hospital Nabha',
              reasonCategory: 'specialist_review',
              clinicalSummary: 'Specialist evaluation needed.',
              status: 'appointment_scheduled',
              plainLanguageStatus:
                'Your referral visit date is scheduled. Please attend on the planned date.',
              allowedNextTransitions: ['patient_attended'],
              appointmentDate: '2026-12-20',
              feedbackNotes: null,
              revision: 1,
              clientCreatedAt: '2026-12-12T08:00:00Z',
              serverReceivedAt: '2026-12-12T08:00:00Z',
              updatedAtServer: '2026-12-12T08:00:00Z',
              statusHistory: [],
            },
          ],
        })
      }
      if (url === `/api/referrals/${referralId}/transition` && method === 'PATCH') {
        return jsonResponse({
          referral: {
            id: referralId,
            status: 'patient_attended',
            allowedNextTransitions: [],
          },
        })
      }
      if (url.startsWith('/api/follow-ups')) {
        return jsonResponse({
          followUps: [
            {
              id: 'fu-1',
              consultationRequestId: '44444444-4444-4444-8444-444444444401',
              patientId: patient.id,
              createdBy: 'doc-1',
              scheduledDate: '2024-01-10',
              instructions: 'Return for blood pressure check',
              status: 'scheduled',
              computedStatus: 'missed',
              plainLanguageStatus:
                'Follow-up planned for 2024-01-10 was missed. Please contact your clinic or health worker.',
              revision: 1,
              clientCreatedAt: '2024-01-01T08:00:00Z',
              serverReceivedAt: '2024-01-01T08:00:00Z',
              updatedAtServer: '2024-01-01T08:00:00Z',
            },
          ],
        })
      }
      return jsonResponse({}, 404)
    })

    render(
      <MemoryRouter>
        <AuthProvider skipInitialFetch>
          <PatientPage />
        </AuthProvider>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(
        screen.getByText(/Your referral visit date is scheduled\. Please attend on the planned date\./),
      ).toBeInTheDocument()
      expect(
        screen.getByText(/Follow-up planned for 2024-01-10 was missed\./),
      ).toBeInTheDocument()
    })

    fireEvent.click(screen.getByRole('button', { name: 'Confirm Patient Attended' }))
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        `/api/referrals/${referralId}/transition`,
        expect.objectContaining({ method: 'PATCH' }),
      )
    })
  })

  it('DoctorPage creates a referral and schedules a follow-up for an active consultation', async () => {
    const consultId = '44444444-4444-4444-8444-444444444401'
    const patientId = '33333333-3333-4333-8333-333333333301'

    const detail = {
      simulatedLabel: 'SIMULATED SESSION — NO LIVE MEDIA',
      consultation: {
        id: consultId,
        patientId,
        consentId: '55555555-5555-4555-8555-555555555501',
        assignedDoctorId: 'doc-1',
        status: 'in_consultation',
        chiefComplaintSummary: 'Fever',
        clientNetworkHint: 'good',
        suggestedMode: 'video',
        selectedMode: 'text',
        modeSelectedByDoctorId: 'doc-1',
        modeSelectedAt: '2026-12-12T08:05:00Z',
        simulatedSessionStatus: 'simulated_connected',
        rejectedByDoctorId: null,
        rejectionReason: null,
        rejectedAt: null,
        emergencyWarningShown: false,
        simulatedAttachments: [],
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
        consentVersion: 'v1.0',
        consentGiven: true,
        noticeLanguage: 'en',
        clientCreatedAt: '2026-12-12T07:55:00Z',
      },
      observations: [],
      patientHistory: [],
      doctorNote: null,
      demoPrescription: null,
      referrals: [],
      followUps: [],
      messages: [],
    }

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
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
              patientId,
              assignedDoctorId: 'doc-1',
              status: 'in_consultation',
              chiefComplaintSummary: 'Fever',
              clientNetworkHint: 'good',
              suggestedMode: 'video',
              selectedMode: 'text',
              simulatedSessionStatus: 'simulated_connected',
              emergencyWarningShown: false,
              simulatedAttachments: [],
              rejectionReason: null,
              revision: 1,
              clientCreatedAt: '2026-12-12T08:00:00Z',
              serverReceivedAt: '2026-12-12T08:01:00Z',
              patient: {
                id: patientId,
                patientCode: 'NBH-DEMO-001',
                fullName: 'Simran Demo Patient',
                ageYears: 34,
                sex: 'female',
                villageLocality: 'Demo Ward 4',
                preferredLanguage: 'en',
              },
              observationCount: 0,
              hasDoctorNote: false,
              hasDemoPrescription: false,
            },
          ],
        })
      }
      if (url === `/api/doctor/consultations/${consultId}`) {
        return jsonResponse(detail)
      }
      if (url === '/api/referrals' && method === 'POST') {
        return jsonResponse({ referral: { id: 'ref-new', status: 'created' } }, 201)
      }
      if (url === '/api/follow-ups' && method === 'POST') {
        return jsonResponse({ followUp: { id: 'fu-new', status: 'scheduled' } }, 201)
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
      expect(screen.getByLabelText('Target facility name (fictional)')).toBeInTheDocument()
    })

    fireEvent.change(screen.getByLabelText('Target facility name (fictional)'), {
      target: { value: 'Demo District Hospital Nabha' },
    })
    fireEvent.change(screen.getByLabelText(/Referral clinical summary/i), {
      target: { value: 'Detailed clinical reason for specialist referral.' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create Referral' }))

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/referrals',
        expect.objectContaining({ method: 'POST' }),
      )
    })

    fireEvent.change(screen.getByLabelText('Follow-up date'), {
      target: { value: '2026-12-28' },
    })
    fireEvent.change(screen.getByLabelText('Follow-up instructions'), {
      target: { value: 'Review fever recovery in 2 weeks' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Schedule Follow-Up' }))

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/follow-ups',
        expect.objectContaining({ method: 'POST' }),
      )
    })
  })
})
