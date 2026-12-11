import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { AppRoutes } from './App'

describe('AppRoutes placeholder routing', () => {
  it.each([
    ['/', 'RuralCare Bridge Foundation'],
    ['/worker', 'Health Worker Workspace'],
    ['/doctor', 'Doctor Workspace'],
    ['/patient', 'Patient Workspace'],
    ['/admin', 'Admin Workspace'],
    ['/unknown-route', 'Page Not Found'],
  ])('renders %s with heading %s', (route, heading) => {
    render(
      <MemoryRouter initialEntries={[route]}>
        <AppRoutes />
      </MemoryRouter>,
    )

    expect(screen.getByRole('heading', { name: heading })).toBeInTheDocument()
  })
})
