import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'

interface PlaceholderPageProps {
  title: string
  description: string
}

function PlaceholderPage({ title, description }: PlaceholderPageProps) {
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
      <p className="mt-2 text-sm text-slate-600">{description}</p>
      <p className="mt-4 inline-block rounded bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
        Phase 1 Placeholder Route — Fictional data only; not clinically validated.
      </p>
    </section>
  )
}

export function AppRoutes() {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div>
            <h1 className="text-lg font-bold text-slate-900">RuralCare Bridge</h1>
            <p className="text-xs text-slate-500">
              Offline-first telehealth prototype · Fictional data only · Not clinically validated
            </p>
          </div>
          <nav aria-label="Workspace routes" className="flex flex-wrap gap-2 text-sm">
            <Link className="rounded-md px-3 py-2 hover:bg-slate-100" to="/">
              Home
            </Link>
            <Link className="rounded-md px-3 py-2 hover:bg-slate-100" to="/worker">
              Health Worker
            </Link>
            <Link className="rounded-md px-3 py-2 hover:bg-slate-100" to="/doctor">
              Doctor
            </Link>
            <Link className="rounded-md px-3 py-2 hover:bg-slate-100" to="/patient">
              Patient
            </Link>
            <Link className="rounded-md px-3 py-2 hover:bg-slate-100" to="/admin">
              Admin
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8">
        <Routes>
          <Route
            path="/"
            element={
              <PlaceholderPage
                title="RuralCare Bridge Foundation"
                description="Phase 1 application shell ready. Select a workspace route above."
              />
            }
          />
          <Route
            path="/worker"
            element={
              <PlaceholderPage
                title="Health Worker Workspace"
                description="Placeholder route for offline patient registration, consent, and vitals capture."
              />
            }
          />
          <Route
            path="/doctor"
            element={
              <PlaceholderPage
                title="Doctor Workspace"
                description="Placeholder route for consultation queue, mode selection, and doctor-approved notes."
              />
            }
          />
          <Route
            path="/patient"
            element={
              <PlaceholderPage
                title="Patient Workspace"
                description="Placeholder route for consultation status, advice, and follow-up tracking."
              />
            }
          />
          <Route
            path="/admin"
            element={
              <PlaceholderPage
                title="Admin Workspace"
                description="Placeholder route for fictional doctor verification and audit monitoring."
              />
            }
          />
          <Route
            path="*"
            element={
              <PlaceholderPage
                title="Page Not Found"
                description="The requested route does not exist."
              />
            }
          />
        </Routes>
      </main>
    </div>
  )
}

export function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}

export default App
