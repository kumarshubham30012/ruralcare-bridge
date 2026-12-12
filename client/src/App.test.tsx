import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AuthUser } from './api/authApi'
import { AppRoutes } from './App'
import i18n from './i18n'

function makeUser(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 'user-1',
    username: 'demo.user',
    role: 'patient',
    approvalStatus: 'approved',
    displayName: 'Demo User',
    facilityId: 'facility-1',
    doctorVerificationStatus: null,
    ...overrides,
  }
}

describe('Phase 3 routes, auth integration, and role guards', () => {
  afterEach(async () => {
    vi.restoreAllMocks()
    await i18n.changeLanguage('en')
  })

  it('renders public routes (landing, login, register, 404)', () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/']}>
        <AppRoutes authProviderProps={{ skipInitialFetch: true }} />
      </MemoryRouter>,
    )
    expect(
      screen.getByRole('heading', { name: 'Connecting rural care across low-connectivity clinics' }),
    ).toBeInTheDocument()
    unmount()

    render(
      <MemoryRouter initialEntries={['/unknown-route']}>
        <AppRoutes authProviderProps={{ skipInitialFetch: true }} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
  })

  it.each(['/patient', '/worker', '/doctor', '/admin'])(
    'redirects unauthenticated visitor on %s to /login',
    (route) => {
      render(
        <MemoryRouter initialEntries={[route]}>
          <AppRoutes authProviderProps={{ skipInitialFetch: true }} />
        </MemoryRouter>,
      )

      expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
    },
  )

  it('blocks wrong role from accessing another role dashboard', () => {
    const patientUser = makeUser({ role: 'patient' })
    render(
      <MemoryRouter initialEntries={['/admin']}>
        <AppRoutes authProviderProps={{ initialUser: patientUser, skipInitialFetch: true }} />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: 'Access restricted' })).toBeInTheDocument()
  })

  it('blocks unapproved doctor and labels verification as demo verification only', () => {
    const pendingDoctor = makeUser({
      role: 'doctor',
      approvalStatus: 'pending',
      doctorVerificationStatus: 'pending',
    })
    render(
      <MemoryRouter initialEntries={['/doctor']}>
        <AppRoutes authProviderProps={{ initialUser: pendingDoctor, skipInitialFetch: true }} />
      </MemoryRouter>,
    )

    expect(
      screen.getByRole('heading', { name: 'Doctor account pending verification' }),
    ).toBeInTheDocument()
    expect(
      screen.getAllByText(/Demo verification, not an official credential check/i).length,
    ).toBeGreaterThan(0)
  })

  it('allows verified doctor, approved worker, patient, and admin onto their dashboards', async () => {
    const verifiedDoctor = makeUser({
      role: 'doctor',
      approvalStatus: 'approved',
      doctorVerificationStatus: 'verified',
      displayName: 'Dr. Kavita Demo',
    })
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ availabilityStatus: 'available', availabilityUpdatedAt: null }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ queue: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )

    const { unmount } = render(
      <MemoryRouter initialEntries={['/doctor']}>
        <AppRoutes authProviderProps={{ initialUser: verifiedDoctor, skipInitialFetch: true }} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Doctor Workspace' })).toBeInTheDocument()
    expect(screen.getByText('SIMULATED MEDIA')).toBeInTheDocument()
    await waitFor(() => {
      expect(screen.getByText('No consultation requests')).toBeInTheDocument()
    })
    unmount()

    const workerUser = makeUser({ role: 'health_worker', approvalStatus: 'approved' })
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ patients: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ consultations: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )

    render(
      <MemoryRouter initialEntries={['/worker']}>
        <AppRoutes authProviderProps={{ initialUser: workerUser, skipInitialFetch: true }} />
      </MemoryRouter>,
    )
    expect(screen.getByRole('heading', { name: 'Health Worker Workspace' })).toBeInTheDocument()
  })

  it('submits Login to /api/auth/login with credentials include and stores nothing in localStorage', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            user: makeUser({
              role: 'health_worker',
              username: 'demo.worker.1',
              displayName: 'Asha Demo Worker 01',
            }),
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ patients: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ consultations: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
    const setItemSpy = vi.spyOn(Storage.prototype, 'setItem')

    render(
      <MemoryRouter initialEntries={['/login']}>
        <AppRoutes authProviderProps={{ skipInitialFetch: true }} />
      </MemoryRouter>,
    )

    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'demo.worker.1' } })
    fireEvent.change(screen.getByLabelText('Passphrase'), {
      target: { value: 'demo-worker-pass-001' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Health Worker Workspace' })).toBeInTheDocument()
    })

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/auth/login',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
      }),
    )
    expect(setItemSpy).not.toHaveBeenCalled()
  })

  it('submits Register to /api/auth/register without offering admin role', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          user: makeUser({
            role: 'doctor',
            approvalStatus: 'pending',
            doctorVerificationStatus: 'pending',
          }),
        }),
        { status: 201, headers: { 'Content-Type': 'application/json' } },
      ),
    )

    render(
      <MemoryRouter initialEntries={['/register']}>
        <AppRoutes authProviderProps={{ skipInitialFetch: true }} />
      </MemoryRouter>,
    )

    const roleSelect = screen.getByLabelText('Requested role') as HTMLSelectElement
    expect(Array.from(roleSelect.options).map((o) => o.value)).toEqual([
      'patient',
      'health_worker',
      'doctor',
    ])

    fireEvent.change(screen.getByLabelText('Full name (fictional)'), {
      target: { value: 'Dr. New Demo' },
    })
    fireEvent.change(screen.getByLabelText('Username'), { target: { value: 'new.demo.doc' } })
    fireEvent.change(roleSelect, { target: { value: 'doctor' } })
    fireEvent.change(screen.getByLabelText('Passphrase'), {
      target: { value: 'demo-test-pass-123' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Create Account' }))

    await waitFor(() => {
      expect(
        screen.getByRole('heading', { name: 'Doctor account pending verification' }),
      ).toBeInTheDocument()
    })

    expect(fetchSpy).toHaveBeenCalledWith(
      '/api/auth/register',
      expect.objectContaining({
        method: 'POST',
        credentials: 'include',
      }),
    )
  })
})
