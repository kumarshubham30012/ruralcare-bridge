import { useTranslation } from 'react-i18next'
import { Banner, Button, Card, StatusBadge } from '../components/ui'
import { MOCK_WORKER_DISAGREEMENTS, MOCK_WORKER_QUEUE } from '../mocks/workerMock'

export function WorkerPage() {
  const { t } = useTranslation()

  return (
    <div className="space-y-5">
      <Banner variant="demo" title={t('banners.demoTitle')}>
        {t('banners.demoBody')}
      </Banner>

      <Banner variant="offline" title={t('banners.offlineTitle')}>
        {t('banners.offlineBody')}
      </Banner>

      <Card
        title={t('worker.title')}
        subtitle={t('worker.subtitle')}
        headerAction={
          <Button variant="secondary" disabled>
            {t('worker.newIntake')}
          </Button>
        }
      >
        <p className="text-sm text-[var(--color-ink-secondary)]">
          Demo Sub-Centre Alpha · Nabha Area (Fictional)
        </p>
      </Card>

      <Card title={t('worker.queueHeading')}>
        <ul className="space-y-3">
          {MOCK_WORKER_QUEUE.map((item) => (
            <li
              key={item.id}
              className="rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold text-[var(--color-ink-primary)]">
                  {item.patientName} ({item.patientDemoId})
                </p>
                <StatusBadge status={item.syncStatus} />
              </div>
              <p className="mt-1.5 text-sm text-[var(--color-ink-secondary)]">
                <strong>{t('worker.vitalsLabel')}:</strong> {item.vitalsSummary}
              </p>
              <p className="mt-1 text-xs text-[var(--color-ink-secondary)]">
                <strong>{t('worker.consentLabel')}:</strong>{' '}
                {item.consentRecorded ? 'Recorded (Demo)' : 'Pending'} · {item.facilityLabel}
              </p>
            </li>
          ))}
        </ul>
      </Card>

      <Card title={t('worker.conflictHeading')}>
        <ul className="space-y-3">
          {MOCK_WORKER_DISAGREEMENTS.map((dis) => (
            <li
              key={dis.id}
              className="rounded-lg border-2 border-red-300 bg-red-50 p-4 text-red-950"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold">{dis.patientName}</p>
                <StatusBadge status={dis.status} />
              </div>
              <p className="mt-2 text-sm">
                <strong>{dis.deviceALabel}:</strong> {dis.readingA}
              </p>
              <p className="mt-1 text-sm">
                <strong>{dis.deviceBLabel}:</strong> {dis.readingB}
              </p>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
