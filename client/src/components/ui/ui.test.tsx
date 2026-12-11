import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import '../../i18n'
import {
  Banner,
  Button,
  Card,
  EmptyState,
  ErrorState,
  FormField,
  Spinner,
  StatusBadge,
} from './index'

describe('Shared UI components', () => {
  it('renders Button with 48px touch target class and handles loading state', () => {
    render(<Button loading>Save Record</Button>)
    const button = screen.getByRole('button', { name: /Save Record/i })
    expect(button).toBeDisabled()
    expect(button.className).toContain('min-h-12')
    expect(button.className).toContain('min-w-12')
  })

  it('renders Card title, subtitle, and body', () => {
    render(
      <Card title="Vitals" subtitle="Demo card">
        <p>Body content</p>
      </Card>,
    )
    expect(screen.getByRole('heading', { name: 'Vitals' })).toBeInTheDocument()
    expect(screen.getByText('Demo card')).toBeInTheDocument()
    expect(screen.getByText('Body content')).toBeInTheDocument()
  })

  it('connects FormField label, input, hint, and error via accessible attributes', () => {
    render(
      <FormField
        id="patient-name"
        label="Patient Name"
        hint="Enter fictional name"
        error="Required field"
      />,
    )
    const input = screen.getByLabelText('Patient Name')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAttribute('aria-describedby', 'patient-name-hint patient-name-error')
    expect(screen.getByRole('alert')).toHaveTextContent('Required field')
  })

  it('renders all StatusBadge variants', () => {
    render(
      <div>
        <StatusBadge status="pending" />
        <StatusBadge status="synced" />
        <StatusBadge status="needs_review" />
      </div>,
    )
    expect(screen.getByText('Pending')).toBeInTheDocument()
    expect(screen.getByText('Synced')).toBeInTheDocument()
    expect(screen.getByText('Needs review')).toBeInTheDocument()
  })

  it('renders Banner variants with appropriate ARIA roles', () => {
    render(
      <div>
        <Banner variant="emergency" title="Emergency guidance">
          Seek in-person care immediately.
        </Banner>
        <Banner variant="offline" title="Offline mode preview">
          Saved locally.
        </Banner>
        <Banner variant="simulated" title="SIMULATED MEDIA">
          Not live.
        </Banner>
        <Banner variant="demo" title="Demo data">
          Fictional records.
        </Banner>
      </div>,
    )
    expect(screen.getByRole('alert')).toHaveTextContent('Seek in-person care immediately.')
    expect(screen.getAllByRole('status')).toHaveLength(3)
  })

  it('renders EmptyState, Spinner, and ErrorState with retry callback', () => {
    const onRetry = vi.fn()
    render(
      <div>
        <EmptyState title="No records" description="Add an entry." />
        <Spinner label="Syncing" />
        <ErrorState message="Network unavailable" onRetry={onRetry} />
      </div>,
    )
    expect(screen.getByText('No records')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('Syncing')
    fireEvent.click(screen.getByRole('button', { name: /Try again/i }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})
