import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../auth/AuthContext'
import '../i18n'
import { AdminPage } from './AdminPage'

function jsonResponse(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('Phase 7 AdminPage workflows', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('supports demo doctor/worker approval, account suspend/reactivate, facility registration, monitoring counts, and audit filtering', async () => {
    const facilityId = '11111111-1111-4111-8111-111111111101'
    const doctorId = '22222222-2222-4222-8222-222222222205'
    const workerId = '22222222-2222-4222-8222-222222222202'

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input)
      const method = init?.method ?? 'GET'

      if (url.startsWith('/api/admin/users') && method === 'GET') {
        return jsonResponse({
          disclaimer: 'Demo verification, not an official credential check',
          users: [
            {
              id: doctorId,
              username: 'demo.doctor.pending',
              role: 'doctor',
              approvalStatus: 'pending',
              displayName: 'Dr. Manpreet Demo',
              facilityId,
              isActive: true,
              createdAt: '2026-12-10T08:00:00Z',
              facility: null,
              doctorProfile: {
                fullName: 'Dr. Manpreet Demo',
                qualification: 'MBBS (Fictional Demo)',
                registrationNumber: 'DEMO-PB-0089',
                registrationCouncil: 'Demo Medical Council',
                verificationStatus: 'pending',
                isDemoCredential: true,
                reviewedAt: null,
                reviewNotes: null,
              },
            },
            {
              id: workerId,
              username: 'demo.worker.1',
              role: 'health_worker',
              approvalStatus: 'pending',
              displayName: 'Asha Demo Worker 01',
              facilityId: null,
              isActive: true,
              createdAt: '2026-12-10T08:00:00Z',
              facility: null,
              doctorProfile: null,
            },
          ],
        })
      }
      if (url === '/api/admin/facilities' && method === 'GET') {
        return jsonResponse({
          facilities: [
            {
              id: facilityId,
              name: 'Demo Sub-Centre Alpha',
              facilityType: 'Sub-Centre (Demo)',
              locality: 'Nabha Area',
              isDemo: true,
              createdAt: '2026-12-10T08:00:00Z',
              userCount: 2,
              patientCount: 2,
            },
          ],
        })
      }
      if (url === '/api/admin/facilities' && method === 'POST') {
        return jsonResponse(
          {
            facility: {
              id: '11111111-1111-4111-8111-111111111102',
              name: 'Demo Sub-Centre Beta',
              facilityType: 'Sub-Centre (Demo)',
              locality: 'Nabha Ward 5',
              isDemo: true,
              createdAt: '2026-12-12T08:00:00Z',
              userCount: 0,
              patientCount: 0,
            },
          },
          201,
        )
      }
      if (url === '/api/admin/monitoring') {
        return jsonResponse({
          consultations: {
            pending: 3,
            awaitingDoctorReview: 2,
            inConsultation: 1,
            completed: 4,
            referred: 1,
            cancelled: 0,
            total: 8,
          },
          referralsByStatus: {
            created: 1,
            awaiting_acceptance: 0,
            accepted: 1,
            appointment_scheduled: 0,
            patient_attended: 0,
            feedback_pending: 1,
            feedback_received: 0,
            closed: 2,
          },
          followUps: {
            scheduledUpcoming: 2,
            missedComputed: 1,
            completed: 3,
            total: 6,
          },
        })
      }
      if (url.startsWith('/api/admin/audit-logs')) {
        return jsonResponse({
          auditLogs: [
            {
              id: '101',
              actorUserId: 'admin-1',
              actorRole: 'admin',
              action: 'FACILITY_CREATED',
              targetType: 'facility',
              targetId: facilityId,
              createdAt: '2026-12-12T09:00:00Z',
            },
          ],
        })
      }
      if (url === `/api/admin/doctors/${doctorId}/verify` && method === 'PATCH') {
        return jsonResponse({
          userId: doctorId,
          verificationStatus: 'verified',
          approvalStatus: 'approved',
          disclaimer: 'Demo verification, not an official credential check',
        })
      }
      if (url === `/api/admin/workers/${workerId}/verify` && method === 'PATCH') {
        return jsonResponse({ userId: workerId, approvalStatus: 'approved', facilityId })
      }
      if (url === `/api/admin/users/${workerId}/status` && method === 'PATCH') {
        return jsonResponse({ userId: workerId, isActive: false })
      }
      return jsonResponse({}, 404)
    })

    render(
      <MemoryRouter>
        <AuthProvider
          skipInitialFetch
          initialUser={{
            id: 'admin-1',
            username: 'demo.admin',
            role: 'admin',
            approvalStatus: 'approved',
            displayName: 'Demo Admin 01',
            facilityId,
            doctorVerificationStatus: null,
          }}
        >
          <AdminPage />
        </AuthProvider>
      </MemoryRouter>,
    )

    await waitFor(() => {
      expect(screen.getByText('Operations Monitoring (Counts Only)')).toBeInTheDocument()
      expect(screen.getByText(/Dr\. Manpreet Demo/)).toBeInTheDocument()
    })

    expect(
      screen.getAllByText(/Demo verification, not an official credential check/i).length,
    ).toBeGreaterThan(0)
    expect(screen.getByText(/Missed \(computed\): 1/i)).toBeInTheDocument()
    expect(screen.getByText(/FACILITY_CREATED/)).toBeInTheDocument()

    // Approve doctor
    fireEvent.click(screen.getByRole('button', { name: 'Approve Doctor (Demo)' }))
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        `/api/admin/doctors/${doctorId}/verify`,
        expect.objectContaining({ method: 'PATCH' }),
      )
    })

    // Approve worker
    fireEvent.click(screen.getByRole('button', { name: 'Approve Worker' }))
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        `/api/admin/workers/${workerId}/verify`,
        expect.objectContaining({ method: 'PATCH' }),
      )
    })

    // Suspend worker
    const suspendButtons = screen.getAllByRole('button', { name: 'Suspend Account' })
    fireEvent.click(suspendButtons[1])
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        `/api/admin/users/${workerId}/status`,
        expect.objectContaining({ method: 'PATCH' }),
      )
    })

    // Register facility
    fireEvent.change(screen.getByLabelText('Facility name (fictional)'), {
      target: { value: 'Demo Sub-Centre Beta' },
    })
    fireEvent.change(screen.getByLabelText('Locality'), {
      target: { value: 'Nabha Ward 5' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Register Facility' }))
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/admin/facilities',
        expect.objectContaining({ method: 'POST' }),
      )
    })

    // Filter audit logs
    fireEvent.change(screen.getByLabelText('Action'), { target: { value: 'FACILITY_CREATED' } })
    fireEvent.click(screen.getByRole('button', { name: 'Filter Audit Logs' }))
    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledWith(
        '/api/admin/audit-logs?action=FACILITY_CREATED',
        expect.anything(),
      )
    })
  })
})
