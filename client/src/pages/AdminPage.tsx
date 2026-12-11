import { useTranslation } from 'react-i18next'
import { Banner, Card, StatusBadge } from '../components/ui'
import { MOCK_ADMIN_AUDIT_LOG, MOCK_DOCTOR_VERIFICATIONS } from '../mocks/adminMock'

export function AdminPage() {
  const { t } = useTranslation()

  return (
    <div className="space-y-5">
      <Banner variant="demo" title={t('banners.demoTitle')}>
        {t('banners.demoBody')}
      </Banner>

      <Card title={t('admin.title')} subtitle={t('admin.subtitle')}>
        <p className="text-sm font-medium text-amber-900">{t('admin.verificationNote')}</p>
      </Card>

      <Card title={t('admin.verificationHeading')}>
        <ul className="space-y-3">
          {MOCK_DOCTOR_VERIFICATIONS.map((doc) => (
            <li
              key={doc.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-4"
            >
              <div>
                <p className="font-bold text-[var(--color-ink-primary)]">{doc.fullName}</p>
                <p className="text-sm text-[var(--color-ink-secondary)]">
                  {doc.qualification} · {t('admin.registrationLabel')}: {doc.demoRegistrationNo}
                </p>
              </div>
              <StatusBadge status={doc.status} />
            </li>
          ))}
        </ul>
      </Card>

      <Card title={t('admin.auditHeading')}>
        <ul className="space-y-2 text-sm">
          {MOCK_ADMIN_AUDIT_LOG.map((entry) => (
            <li
              key={entry.id}
              className="rounded-lg border border-[var(--color-border-strong)] bg-white px-3.5 py-2.5"
            >
              <span className="font-mono text-xs text-[var(--color-ink-secondary)]">
                {entry.timestamp}
              </span>{' '}
              — <strong>{entry.actor}:</strong> {entry.action}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
