import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { getHomePathForRole, useAuth } from '../auth/authContextState'
import { Banner, Button, Card, ErrorState, FormField } from '../components/ui'

export function LoginPage() {
  const { t } = useTranslation()
  const { login } = useAuth()
  const navigate = useNavigate()
  const [submitting, setSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setErrorMessage(null)

    const form = event.currentTarget
    const formData = new FormData(form)
    const username = String(formData.get('username') ?? '').trim()
    const password = String(formData.get('password') ?? '')

    if (!username || !password) {
      setErrorMessage('Username and passphrase are required.')
      return
    }

    setSubmitting(true)
    try {
      const user = await login({ username, password })
      form.reset()
      void navigate(getHomePathForRole(user.role), { replace: true })
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Sign in failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-5">
      <Banner variant="demo" title={t('banners.demoTitle')}>
        {t('banners.demoBody')}
      </Banner>

      <Card title={t('auth.loginTitle')} subtitle={t('auth.loginSubtitle')}>
        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          <FormField
            id="login-username"
            name="username"
            type="text"
            required
            autoComplete="username"
            label={t('auth.usernameLabel')}
            placeholder={t('auth.usernamePlaceholder')}
          />

          <FormField
            id="login-password"
            name="password"
            type="password"
            required
            autoComplete="current-password"
            label={t('auth.passwordLabel')}
            placeholder={t('auth.passwordPlaceholder')}
          />

          {errorMessage ? <ErrorState message={errorMessage} /> : null}

          <Button type="submit" loading={submitting} className="w-full">
            {t('auth.loginSubmit')}
          </Button>
        </form>

        <div className="mt-5 border-t border-[var(--color-border-strong)] pt-4">
          <Link
            to="/register"
            className="inline-flex min-h-12 items-center text-sm font-semibold text-[var(--color-brand-800)] underline"
          >
            {t('auth.toRegister')}
          </Link>
        </div>
      </Card>
    </div>
  )
}
