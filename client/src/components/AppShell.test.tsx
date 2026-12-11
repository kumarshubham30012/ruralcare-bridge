import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { AuthProvider } from '../auth/AuthContext'
import i18n from '../i18n'
import { AppShell } from './AppShell'

describe('AppShell layout and accessibility controls', () => {
  afterEach(async () => {
    await i18n.changeLanguage('en')
    document.documentElement.classList.remove('text-scale-large')
  })

  it('renders persistent emergency guidance banner and navigation landmarks', () => {
    render(
      <MemoryRouter initialEntries={['/worker']}>
        <AuthProvider skipInitialFetch>
          <AppShell>
            <p>Workspace body</p>
          </AppShell>
        </AuthProvider>
      </MemoryRouter>,
    )

    expect(screen.getByRole('alert')).toHaveTextContent(/do not wait for an online consultation/i)
    expect(screen.getByRole('navigation', { name: 'Primary navigation' })).toBeInTheDocument()
    expect(screen.getByRole('navigation', { name: 'Mobile bottom navigation' })).toBeInTheDocument()
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content')
  })

  it('toggles language between English and Hindi', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider skipInitialFetch>
          <AppShell>
            <p>Content</p>
          </AppShell>
        </AuthProvider>
      </MemoryRouter>,
    )

    const langButton = screen.getByRole('button', { name: 'Language' })
    fireEvent.click(langButton)

    expect(screen.getByRole('alert')).toHaveTextContent('आपातकालीन मार्गदर्शन')
  })

  it('toggles root text-scale-large class for readability', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider skipInitialFetch>
          <AppShell>
            <p>Content</p>
          </AppShell>
        </AuthProvider>
      </MemoryRouter>,
    )

    const sizeButton = screen.getByRole('button', { name: 'Text size' })
    expect(document.documentElement.classList.contains('text-scale-large')).toBe(false)

    fireEvent.click(sizeButton)
    expect(sizeButton).toHaveAttribute('aria-pressed', 'true')
    expect(document.documentElement.classList.contains('text-scale-large')).toBe(true)
  })

  it('does not render the Phase 2 DevRoleSwitcher after Phase 3 removal', () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AuthProvider skipInitialFetch>
          <AppShell>
            <p>Content</p>
          </AppShell>
        </AuthProvider>
      </MemoryRouter>,
    )

    expect(screen.queryByLabelText('Dev role shortcut')).not.toBeInTheDocument()
  })
})
