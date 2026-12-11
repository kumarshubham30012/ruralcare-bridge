import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { AppRoutes } from './App'
import i18n from './i18n'

describe('Phase 2 routes and dashboard safety shells', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en')
  })

  it.each([
    ['/', 'Connecting rural care across low-connectivity clinics'],
    ['/login', 'Sign in'],
    ['/register', 'Create demo account'],
    ['/patient', 'Patient Workspace'],
    ['/worker', 'Health Worker Workspace'],
    ['/doctor', 'Doctor Workspace'],
    ['/admin', 'Admin Workspace'],
    ['/unknown-route', 'Page not found'],
  ])('renders %s with expected heading and emergency banner', (route, heading) => {
    render(
      <MemoryRouter initialEntries={[route]}>
        <AppRoutes />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(
      /do not wait for an online consultation/i,
    )
  })

  it.each(['/patient', '/worker', '/doctor', '/admin'])(
    'shows visible Demo data banner on %s dashboard',
    (route) => {
      render(
        <MemoryRouter initialEntries={[route]}>
          <AppRoutes />
        </MemoryRouter>,
      )

      expect(screen.getByText('Demo data')).toBeInTheDocument()
    },
  )

  it('keeps Login and Register as UI-only shells without storing passwords', () => {
    render(
      <MemoryRouter initialEntries={['/login']}>
        <AppRoutes />
      </MemoryRouter>,
    )

    const passwordInput = screen.getByLabelText('Passphrase') as HTMLInputElement
    fireEvent.change(passwordInput, { target: { value: 'demo-only-input' } })
    fireEvent.click(screen.getByRole('button', { name: /Continue \(Demo UI\)/i }))

    expect(passwordInput.value).toBe('')
    expect(screen.getByText(/Demo only, not connected/i)).toBeInTheDocument()
  })

  it('shows Demo only, not connected on Register submit and resets form', () => {
    render(
      <MemoryRouter initialEntries={['/register']}>
        <AppRoutes />
      </MemoryRouter>,
    )

    const passwordInput = screen.getByLabelText('Passphrase') as HTMLInputElement
    fireEvent.change(passwordInput, { target: { value: 'demo-only-input' } })
    fireEvent.click(screen.getByRole('button', { name: /Submit Request \(Demo UI\)/i }))

    expect(passwordInput.value).toBe('')
    expect(screen.getByText(/Demo only, not connected/i)).toBeInTheDocument()
  })

  it('displays Draft and SIMULATED labels on Doctor workspace and hides Draft on Patient workspace', () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/doctor']}>
        <AppRoutes />
      </MemoryRouter>,
    )

    expect(screen.getAllByText(/DRAFT — AI Assistant Summary/i).length).toBeGreaterThan(0)
    expect(screen.getByText('SIMULATED MEDIA')).toBeInTheDocument()

    unmount()

    render(
      <MemoryRouter initialEntries={['/patient']}>
        <AppRoutes />
      </MemoryRouter>,
    )

    expect(screen.queryByText(/DRAFT — AI Assistant Summary/i)).not.toBeInTheDocument()
  })

  it('displays both conflicting offline BP readings on Worker workspace', () => {
    render(
      <MemoryRouter initialEntries={['/worker']}>
        <AppRoutes />
      </MemoryRouter>,
    )

    expect(screen.getByText(/120\/80 mmHg \(10:05\)/i)).toBeInTheDocument()
    expect(screen.getByText(/150\/100 mmHg \(10:12\)/i)).toBeInTheDocument()
  })
})
