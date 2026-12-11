import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Card } from '../components/ui'

export function NotFoundPage() {
  const { t } = useTranslation()

  return (
    <Card title={t('notFound.title')}>
      <p className="text-sm text-[var(--color-ink-secondary)]">{t('notFound.body')}</p>
      <Link
        to="/"
        className="mt-4 inline-flex min-h-12 items-center rounded-lg bg-[var(--color-brand-700)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--color-brand-800)]"
      >
        {t('notFound.backHome')}
      </Link>
    </Card>
  )
}
