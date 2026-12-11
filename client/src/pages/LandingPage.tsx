import { Activity, ArrowRight, ShieldCheck, Stethoscope, User } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Banner, Card } from '../components/ui'

export function LandingPage() {
  const { t } = useTranslation()

  const roleCards = [
    {
      to: '/worker',
      title: t('nav.worker'),
      description: t('worker.subtitle'),
      icon: Activity,
    },
    {
      to: '/doctor',
      title: t('nav.doctor'),
      description: t('doctor.subtitle'),
      icon: Stethoscope,
    },
    {
      to: '/patient',
      title: t('nav.patient'),
      description: t('patient.subtitle'),
      icon: User,
    },
    {
      to: '/admin',
      title: t('nav.admin'),
      description: t('admin.subtitle'),
      icon: ShieldCheck,
    },
  ]

  return (
    <div className="space-y-6">
      <Banner variant="demo" title={t('banners.demoTitle')}>
        {t('banners.demoBody')}
      </Banner>

      <Card>
        <h1 className="text-2xl font-extrabold tracking-tight text-[var(--color-ink-primary)] sm:text-3xl">
          {t('landing.heading')}
        </h1>
        <p className="mt-3 max-w-2xl text-base text-[var(--color-ink-secondary)]">
          {t('landing.subheading')}
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            to="/worker"
            className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-[var(--color-brand-700)] px-5 py-2.5 text-base font-semibold text-white hover:bg-[var(--color-brand-800)]"
          >
            <span>{t('landing.getStarted')}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
          <Link
            to="/login"
            className="inline-flex min-h-12 items-center rounded-lg border border-[var(--color-border-strong)] bg-white px-5 py-2.5 text-base font-semibold text-[var(--color-ink-primary)] hover:bg-[var(--color-surface-muted)]"
          >
            {t('landing.signIn')}
          </Link>
          <Link
            to="/register"
            className="inline-flex min-h-12 items-center rounded-lg border border-[var(--color-border-strong)] bg-white px-5 py-2.5 text-base font-semibold text-[var(--color-ink-primary)] hover:bg-[var(--color-surface-muted)]"
          >
            {t('landing.register')}
          </Link>
        </div>
      </Card>

      <section aria-labelledby="role-cards-heading" className="space-y-3">
        <h2 id="role-cards-heading" className="text-lg font-bold text-[var(--color-ink-primary)]">
          {t('landing.roleCardsHeading')}
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {roleCards.map(({ to, title, description, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="group flex min-h-12 flex-col justify-between rounded-xl border border-[var(--color-border-strong)] bg-white p-5 transition-colors hover:border-[var(--color-brand-700)] hover:bg-[var(--color-brand-50)]"
            >
              <div>
                <div className="flex items-center gap-2.5">
                  <Icon className="h-5 w-5 text-[var(--color-brand-700)]" aria-hidden="true" />
                  <h3 className="text-base font-bold text-[var(--color-ink-primary)]">{title}</h3>
                </div>
                <p className="mt-2 text-sm text-[var(--color-ink-secondary)]">{description}</p>
              </div>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-[var(--color-brand-800)]">
                <span>{title}</span>
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      <Card title={t('landing.nonClaimsTitle')}>
        <p className="text-sm text-[var(--color-ink-secondary)]">{t('landing.nonClaimsBody')}</p>
      </Card>
    </div>
  )
}
