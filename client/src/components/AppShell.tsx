import {
  Activity,
  Home,
  Languages,
  LogIn,
  LogOut,
  ShieldCheck,
  Stethoscope,
  Type,
  User,
  UserPlus,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/authContextState'
import { NotificationBell } from './NotificationBell'
import { Banner, Button } from './ui'

export interface AppShellProps {
  children: ReactNode
}

export function AppShell({ children }: AppShellProps) {
  const { t, i18n } = useTranslation()
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [largeText, setLargeText] = useState(false)

  useEffect(() => {
    document.documentElement.classList.toggle('text-scale-large', largeText)
    return () => {
      document.documentElement.classList.remove('text-scale-large')
    }
  }, [largeText])

  const currentLanguage = i18n.language.startsWith('hi') ? 'hi' : 'en'

  const toggleLanguage = () => {
    const nextLanguage = currentLanguage === 'en' ? 'hi' : 'en'
    void i18n.changeLanguage(nextLanguage)
  }

  const handleSignOut = async () => {
    await logout()
    void navigate('/login')
  }

  const allNavItems = [
    { to: '/', label: t('nav.landing'), icon: Home, end: true, show: true },
    {
      to: '/patient',
      label: t('nav.patient'),
      icon: User,
      end: false,
      show: !user || user.role === 'patient',
    },
    {
      to: '/worker',
      label: t('nav.worker'),
      icon: Activity,
      end: false,
      show: !user || user.role === 'health_worker',
    },
    {
      to: '/doctor',
      label: t('nav.doctor'),
      icon: Stethoscope,
      end: false,
      show: !user || user.role === 'doctor',
    },
    {
      to: '/admin',
      label: t('nav.admin'),
      icon: ShieldCheck,
      end: false,
      show: !user || user.role === 'admin',
    },
    { to: '/login', label: t('nav.login'), icon: LogIn, end: false, show: !user },
    { to: '/register', label: t('nav.register'), icon: UserPlus, end: false, show: !user },
  ]

  const visibleNavItems = allNavItems.filter((item) => item.show)
  const mobileItems = visibleNavItems.slice(0, 5)

  return (
    <div className="min-h-screen bg-[var(--color-surface-canvas)] text-[var(--color-ink-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-[var(--color-brand-700)] focus:px-4 focus:py-3 focus:text-sm focus:font-bold focus:text-white"
      >
        {t('app.skipToContent')}
      </a>

      <header className="sticky top-0 z-10 border-b border-[var(--color-border-strong)] bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <p className="text-lg font-extrabold tracking-tight text-[var(--color-brand-800)]">
              {t('app.name')}
            </p>
            <p className="text-xs text-[var(--color-ink-secondary)]">{t('app.tagline')}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleLanguage}
              aria-label={t('controls.languageLabel')}
              className="inline-flex min-h-12 min-w-12 items-center gap-2 rounded-lg border border-[var(--color-border-strong)] bg-white px-3 text-sm font-semibold text-[var(--color-ink-primary)] hover:bg-[var(--color-surface-muted)]"
            >
              <Languages className="h-4 w-4" aria-hidden="true" />
              <span>
                {currentLanguage === 'en' ? t('controls.switchToHindi') : t('controls.switchToEnglish')}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setLargeText((prev) => !prev)}
              aria-pressed={largeText}
              aria-label={t('controls.textSizeLabel')}
              className="inline-flex min-h-12 min-w-12 items-center gap-2 rounded-lg border border-[var(--color-border-strong)] bg-white px-3 text-sm font-semibold text-[var(--color-ink-primary)] hover:bg-[var(--color-surface-muted)]"
            >
              <Type className="h-4 w-4" aria-hidden="true" />
              <span>
                {t('controls.textSizeLabel')}:{' '}
                {largeText ? t('controls.textLarge') : t('controls.textStandard')}
              </span>
            </button>

            {user ? (
              <div className="flex items-center gap-2">
                <NotificationBell />
                <span className="rounded-lg bg-[var(--color-brand-50)] px-3 py-2 text-xs font-bold text-[var(--color-brand-800)]">
                  {user.displayName} ({user.role})
                </span>
                <Button variant="secondary" onClick={() => void handleSignOut()}>
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>{t('controls.signOut')}</span>
                </Button>
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <div className="mx-auto flex max-w-6xl gap-6 px-4 pt-5">
        <aside className="hidden w-60 shrink-0 md:block">
          <nav
            aria-label={t('nav.ariaLabel')}
            className="sticky top-24 flex flex-col gap-1.5 rounded-xl border border-[var(--color-border-strong)] bg-white p-3"
          >
            {visibleNavItems.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `flex min-h-12 items-center gap-3 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                    isActive
                      ? 'bg-[var(--color-brand-700)] text-white'
                      : 'text-[var(--color-ink-primary)] hover:bg-[var(--color-surface-muted)]'
                  }`
                }
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </aside>

        <main id="main-content" tabIndex={-1} className="min-w-0 flex-1 space-y-5 pb-28 md:pb-10">
          <Banner variant="emergency" title={t('banners.emergencyTitle')}>
            {t('banners.emergencyBody')}
          </Banner>

          {children}
        </main>
      </div>

      <nav
        aria-label={t('nav.mobileAriaLabel')}
        className="fixed inset-x-0 bottom-0 z-20 grid grid-flow-col auto-cols-fr border-t border-[var(--color-border-strong)] bg-white md:hidden"
      >
        {mobileItems.map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              `flex min-h-12 min-w-12 flex-col items-center justify-center gap-0.5 px-1 py-2 text-xs font-semibold ${
                isActive
                  ? 'bg-[var(--color-brand-50)] text-[var(--color-brand-800)]'
                  : 'text-[var(--color-ink-secondary)]'
              }`
            }
          >
            <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="truncate">{label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
