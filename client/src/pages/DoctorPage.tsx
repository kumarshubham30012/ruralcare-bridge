import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Banner, Button, Card, StatusBadge } from '../components/ui'
import { MOCK_DOCTOR_QUEUE, type MockConsultMode } from '../mocks/doctorMock'

export function DoctorPage() {
  const { t } = useTranslation()
  const [selectedMode, setSelectedMode] = useState<MockConsultMode>('audio')

  const modes: { id: MockConsultMode; label: string }[] = [
    { id: 'video', label: t('doctor.modeVideo') },
    { id: 'audio', label: t('doctor.modeAudio') },
    { id: 'text', label: t('doctor.modeText') },
    { id: 'async', label: t('doctor.modeAsync') },
  ]

  return (
    <div className="space-y-5">
      <Banner variant="demo" title={t('banners.demoTitle')}>
        {t('banners.demoBody')} · {t('auth.demoVerificationHeading')}.
      </Banner>

      <Banner variant="simulated" title={t('banners.simulatedTitle')}>
        {t('banners.simulatedBody')}
      </Banner>

      <Card title={t('doctor.title')} subtitle={t('doctor.subtitle')}>
        <p className="text-sm font-semibold text-[var(--color-ink-primary)]">
          {t('doctor.modeHeading')}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {modes.map((mode) => (
            <Button
              key={mode.id}
              variant={selectedMode === mode.id ? 'primary' : 'secondary'}
              aria-pressed={selectedMode === mode.id}
              onClick={() => setSelectedMode(mode.id)}
            >
              {mode.label}
            </Button>
          ))}
        </div>
      </Card>

      <Card title={t('doctor.queueHeading')}>
        <ul className="space-y-4">
          {MOCK_DOCTOR_QUEUE.map((item) => (
            <li
              key={item.id}
              className="space-y-3 rounded-xl border border-[var(--color-border-strong)] bg-white p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-[var(--color-ink-primary)]">
                    {item.patientName} ({item.patientDemoId})
                  </p>
                  <p className="text-xs text-[var(--color-ink-secondary)]">
                    Network hint: {item.networkHint} · Suggested: {item.suggestedMode}
                  </p>
                </div>
                <StatusBadge status={item.status} />
              </div>

              <p className="text-sm text-[var(--color-ink-primary)]">{item.vitals}</p>

              <div className="rounded-lg border-2 border-dashed border-amber-500 bg-amber-50 p-3.5 text-amber-950">
                <p className="text-xs font-extrabold uppercase tracking-wide">
                  {t('doctor.aiDraftTitle')}
                </p>
                <p className="mt-1 text-sm">{item.aiDraftSummary}</p>
                {item.aiMissingFields.length > 0 ? (
                  <p className="mt-2 text-xs">
                    <strong>Missing info:</strong> {item.aiMissingFields.join('; ')}
                  </p>
                ) : null}
                {item.aiWarningFlags.length > 0 ? (
                  <p className="mt-1 text-xs font-semibold">
                    <strong>Flagged for review:</strong> {item.aiWarningFlags.join('; ')}
                  </p>
                ) : null}
                <p className="mt-2 text-xs italic">{t('doctor.aiDraftDisclaimer')}</p>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}
