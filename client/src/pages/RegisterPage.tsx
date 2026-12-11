import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Banner, Button, Card, FormField } from '../components/ui'

export function RegisterPage() {
  const { t } = useTranslation()
  const [submittedNotice, setSubmittedNotice] = useState(false)

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    // Phase 2 UI shell only: clear inputs immediately and never store passwords
    event.currentTarget.reset()
    setSubmittedNotice(true)
  }

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <Banner variant="demo" title={t('banners.demoTitle')}>
        {t('banners.demoBody')}
      </Banner>

      <Card title={t('auth.registerTitle')} subtitle={t('auth.registerSubtitle')}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField
            id="register-fullname"
            name="fullName"
            type="text"
            label={t('auth.fullNameLabel')}
            placeholder={t('auth.fullNamePlaceholder')}
          />

          <FormField
            id="register-username"
            name="username"
            type="text"
            autoComplete="username"
            label={t('auth.usernameLabel')}
            placeholder={t('auth.usernamePlaceholder')}
          />

          <FormField id="register-role" label={t('auth.roleLabel')}>
            <select
              id="register-role"
              name="role"
              defaultValue="worker"
              className="min-h-12 w-full rounded-lg border border-[var(--color-border-strong)] bg-white px-3.5 py-2.5 text-base text-[var(--color-ink-primary)]"
            >
              <option value="patient">{t('auth.rolePatient')}</option>
              <option value="worker">{t('auth.roleWorker')}</option>
              <option value="doctor">{t('auth.roleDoctor')}</option>
            </select>
          </FormField>

          <FormField
            id="register-password"
            name="password"
            type="password"
            autoComplete="off"
            label={t('auth.passwordLabel')}
            placeholder={t('auth.passwordPlaceholder')}
          />

          <Button type="submit" className="w-full">
            {t('auth.registerSubmit')}
          </Button>
        </form>

        {submittedNotice ? (
          <div
            role="status"
            className="mt-4 rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm font-semibold text-amber-950"
          >
            {t('auth.demoOnlyNotice')}
          </div>
        ) : null}

        <div className="mt-5 border-t border-[var(--color-border-strong)] pt-4">
          <Link
            to="/login"
            className="inline-flex min-h-12 items-center text-sm font-semibold text-[var(--color-brand-800)] underline"
          >
            {t('auth.toLogin')}
          </Link>
        </div>
      </Card>
    </div>
  )
}
