import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { getHomePathForRole, useAuth } from '../auth/authContextState'
import { Banner, Button, Card, ErrorState, FormField } from '../components/ui'

export function RegisterPage() {
  const { t } = useTranslation()
  const { register } = useAuth()
  const navigate = useNavigate()
  const [selectedRole, setSelectedRole] = useState<'patient' | 'health_worker' | 'doctor'>(
    'patient',
  )
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage(null)

    const form = event.currentTarget
    const formData = new FormData(form)
    const displayName = String(formData.get('fullName') ?? '').trim()
    const username = String(formData.get('username') ?? '').trim()
    const password = String(formData.get('password') ?? '')
    const qualification = String(formData.get('qualification') ?? '').trim()
    const registrationNumber = String(formData.get('registrationNumber') ?? '').trim()

    if (!displayName || !username || password.length < 8) {
      setErrorMessage('Full name, username, and passphrase (at least 8 characters) are required.')
      return
    }

    setSubmitting(true)
    try {
      const user = await register({
        displayName,
        username,
        password,
        role: selectedRole,
        ...(selectedRole === 'doctor' && qualification ? { qualification } : {}),
        ...(selectedRole === 'doctor' && registrationNumber ? { registrationNumber } : {}),
      })
      form.reset()
      void navigate(getHomePathForRole(user.role), { replace: true })
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Registration failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <Banner variant="demo" title={t('banners.demoTitle')}>
        {t('banners.demoBody')}
      </Banner>

      <Card title={t('auth.registerTitle')} subtitle={t('auth.registerSubtitle')}>
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          <FormField
            id="register-fullname"
            name="fullName"
            type="text"
            required
            label={t('auth.fullNameLabel')}
            placeholder={t('auth.fullNamePlaceholder')}
          />

          <FormField
            id="register-username"
            name="username"
            type="text"
            required
            autoComplete="username"
            label={t('auth.usernameLabel')}
            placeholder={t('auth.usernamePlaceholder')}
          />

          <FormField id="register-role" label={t('auth.roleLabel')}>
            <select
              id="register-role"
              name="role"
              value={selectedRole}
              onChange={(event) =>
                setSelectedRole(event.target.value as 'patient' | 'health_worker' | 'doctor')
              }
              className="min-h-12 w-full rounded-lg border border-[var(--color-border-strong)] bg-white px-3.5 py-2.5 text-base text-[var(--color-ink-primary)]"
            >
              <option value="patient">{t('auth.rolePatient')}</option>
              <option value="health_worker">{t('auth.roleWorker')}</option>
              <option value="doctor">{t('auth.roleDoctor')}</option>
            </select>
          </FormField>

          {selectedRole === 'doctor' ? (
            <div className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-3.5">
              <p className="text-xs font-bold text-amber-950">
                {t('auth.demoVerificationHeading')}
              </p>
              <FormField
                id="register-qualification"
                name="qualification"
                type="text"
                label={t('auth.qualificationLabel')}
                placeholder="e.g. MBBS (Fictional Demo)"
              />
              <FormField
                id="register-regno"
                name="registrationNumber"
                type="text"
                label={t('auth.registrationNumberLabel')}
                placeholder="e.g. DEMO-PB-0099"
              />
            </div>
          ) : null}

          <FormField
            id="register-password"
            name="password"
            type="password"
            required
            autoComplete="new-password"
            label={t('auth.passwordLabel')}
            placeholder={t('auth.passwordPlaceholder')}
          />

          {errorMessage ? <ErrorState message={errorMessage} /> : null}

          <Button type="submit" loading={submitting} className="w-full">
            {t('auth.registerSubmit')}
          </Button>
        </form>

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
