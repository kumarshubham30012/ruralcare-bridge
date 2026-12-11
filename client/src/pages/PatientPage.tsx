import { useTranslation } from 'react-i18next'
import { Banner, Card, EmptyState, StatusBadge } from '../components/ui'
import {
  MOCK_PATIENT_CONSULTATIONS,
  MOCK_PATIENT_FOLLOW_UPS,
  MOCK_PATIENT_PROFILE,
} from '../mocks/patientMock'

export function PatientPage() {
  const { t } = useTranslation()

  return (
    <div className="space-y-5">
      <Banner variant="demo" title={t('banners.demoTitle')}>
        {t('banners.demoBody')}
      </Banner>

      <Card
        title={t('patient.title')}
        subtitle={`${MOCK_PATIENT_PROFILE.displayName} (${MOCK_PATIENT_PROFILE.demoId}) · ${MOCK_PATIENT_PROFILE.locality}`}
      >
        <p className="text-sm text-[var(--color-ink-secondary)]">{t('patient.subtitle')}</p>
      </Card>

      <Card title={t('patient.consultationsHeading')}>
        <ul className="space-y-4">
          {MOCK_PATIENT_CONSULTATIONS.map((item) => (
            <li
              key={item.id}
              className="rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-[var(--color-ink-primary)]">
                  {item.dateLabel} · {item.mode}
                </p>
                <StatusBadge status={item.syncStatus} />
              </div>
              <p className="mt-2 text-sm text-[var(--color-ink-secondary)]">
                <strong>{t('patient.doctorLabel')}:</strong> {item.doctorName}
              </p>
              <p className="mt-1 text-sm text-[var(--color-ink-primary)]">
                <strong>{t('patient.adviceLabel')}:</strong> {item.doctorApprovedAdvice}
              </p>
              <p className="mt-1 text-sm text-[var(--color-ink-secondary)]">
                <strong>{t('patient.referralLabel')}:</strong> {item.referralSummary}
              </p>
            </li>
          ))}
        </ul>
      </Card>

      <Card title={t('patient.followUpsHeading')}>
        {MOCK_PATIENT_FOLLOW_UPS.length === 0 ? (
          <EmptyState title={t('patient.noFollowUps')} />
        ) : (
          <ul className="space-y-3">
            {MOCK_PATIENT_FOLLOW_UPS.map((fu) => (
              <li
                key={fu.id}
                className="rounded-lg border border-[var(--color-border-strong)] bg-white p-4"
              >
                <p className="font-bold text-[var(--color-brand-800)]">
                  {fu.dueDate} · {fu.clinicLabel}
                </p>
                <p className="mt-1 text-sm text-[var(--color-ink-secondary)]">{fu.note}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  )
}
