import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  ConsultationMode,
  DoctorCaseDetail,
  SimulatedSessionStatus,
} from '../../api/doctorApi'
import { Banner, Button, Card } from '../ui'

export interface SimulatedSessionPanelProps {
  detail: DoctorCaseDetail
  busy: boolean
  onSelectMode: (mode: ConsultationMode) => Promise<void>
  onUpdateSessionStatus: (
    simulatedSessionStatus: SimulatedSessionStatus,
    consultationStatus?: 'in_consultation' | 'completed',
  ) => Promise<void>
  onSendMessage: (messageText: string) => Promise<void>
}

const SESSION_STATUS_LABELS: Record<SimulatedSessionStatus, string> = {
  not_started: 'Not started (SIMULATED)',
  simulated_connected: 'SIMULATED Connected',
  simulated_on_hold: 'SIMULATED On Hold',
  simulated_ended: 'SIMULATED Ended',
}

export function SimulatedSessionPanel({
  detail,
  busy,
  onSelectMode,
  onUpdateSessionStatus,
  onSendMessage,
}: SimulatedSessionPanelProps) {
  const { t } = useTranslation()
  const [messageInput, setMessageInput] = useState('')
  const { consultation, messages } = detail
  const canOperateSession = consultation.status === 'in_consultation'

  const modes: { id: ConsultationMode; label: string }[] = [
    { id: 'video', label: t('doctor.modeVideo') },
    { id: 'audio', label: t('doctor.modeAudio') },
    { id: 'text', label: t('doctor.modeText') },
    { id: 'asynchronous', label: t('doctor.modeAsync') },
  ]

  const handleMessageSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const trimmed = messageInput.trim()
    if (!trimmed) return
    await onSendMessage(trimmed)
    setMessageInput('')
  }

  return (
    <Card
      title="Consultation Mode & SIMULATED Session"
      subtitle="Network status is informational only — the doctor decides consultation mode."
    >
      <div className="space-y-4">
        <div className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm">
          <span className="font-semibold text-[var(--color-ink-primary)]">
            Client network status (information only):
          </span>{' '}
          <span className="font-mono">{consultation.clientNetworkHint ?? 'not reported'}</span>
          {consultation.suggestedMode ? (
            <span className="ml-2 text-xs text-[var(--color-ink-secondary)]">
              · Intake hint: {consultation.suggestedMode}
            </span>
          ) : null}
        </div>

        <div>
          <p className="text-sm font-semibold text-[var(--color-ink-primary)]">
            {t('doctor.modeHeading')}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {modes.map((mode) => (
              <Button
                key={mode.id}
                variant={consultation.selectedMode === mode.id ? 'primary' : 'secondary'}
                aria-pressed={consultation.selectedMode === mode.id}
                disabled={!canOperateSession || busy}
                onClick={() => void onSelectMode(mode.id)}
              >
                {mode.label}
              </Button>
            ))}
          </div>
          {!canOperateSession ? (
            <p className="mt-1.5 text-xs text-[var(--color-ink-secondary)]">
              Accept this consultation request first to choose mode and run the simulated session.
            </p>
          ) : null}
        </div>

        <div className="space-y-3 rounded-xl border-2 border-indigo-400 bg-indigo-50/70 p-4">
          <Banner variant="simulated" title="SIMULATED SESSION — NO LIVE VIDEO OR AUDIO">
            {detail.simulatedLabel} · Selected mode:{' '}
            <strong>{consultation.selectedMode ?? 'none selected'}</strong> · Session status:{' '}
            <strong>{SESSION_STATUS_LABELS[consultation.simulatedSessionStatus]}</strong>
          </Banner>

          {(consultation.selectedMode === 'video' || consultation.selectedMode === 'audio') && (
            <div
              data-testid="simulated-media-preview"
              className="rounded-lg border border-dashed border-indigo-500 bg-white p-4 text-center"
            >
              <p className="text-xs font-extrabold uppercase tracking-wide text-indigo-900">
                SIMULATED {consultation.selectedMode.toUpperCase()} VIEWPORT
              </p>
              <p className="mt-1 text-sm text-[var(--color-ink-secondary)]">
                No real camera, microphone, WebRTC, or media stream is active.
              </p>
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              disabled={!canOperateSession || busy}
              onClick={() => void onUpdateSessionStatus('simulated_connected')}
            >
              Start Simulated Session
            </Button>
            <Button
              variant="secondary"
              disabled={!canOperateSession || busy}
              onClick={() => void onUpdateSessionStatus('simulated_on_hold')}
            >
              Put SIMULATED On Hold
            </Button>
            <Button
              variant="secondary"
              disabled={!canOperateSession || busy}
              onClick={() => void onUpdateSessionStatus('simulated_ended')}
            >
              End Simulated Session
            </Button>
            <Button
              variant="secondary"
              disabled={!canOperateSession || busy}
              onClick={() => void onUpdateSessionStatus('simulated_ended', 'completed')}
            >
              Mark Consultation Completed
            </Button>
          </div>

          <div className="space-y-2 rounded-lg border border-indigo-200 bg-white p-3">
            <p className="text-xs font-bold uppercase tracking-wide text-[var(--color-ink-secondary)]">
              Simulated Text / Async Thread ({messages.length})
            </p>
            {messages.length === 0 ? (
              <p className="text-xs text-[var(--color-ink-secondary)]">
                No simulated messages recorded yet.
              </p>
            ) : (
              <ul className="space-y-2">
                {messages.map((msg) => (
                  <li key={msg.id} className="rounded bg-slate-50 px-3 py-2 text-sm">
                    <div className="flex items-center justify-between text-xs text-[var(--color-ink-secondary)]">
                      <span className="font-semibold">
                        {msg.senderName} ({msg.senderRole}) · SIMULATED
                      </span>
                      <span>{new Date(msg.clientCreatedAt).toLocaleString()}</span>
                    </div>
                    <p className="mt-1 text-[var(--color-ink-primary)]">{msg.messageText}</p>
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={(e) => void handleMessageSubmit(e)} className="flex flex-wrap gap-2 pt-1">
              <label htmlFor="sim-message-input" className="sr-only">
                Simulated session message
              </label>
              <input
                id="sim-message-input"
                type="text"
                value={messageInput}
                onChange={(e) => setMessageInput(e.target.value)}
                placeholder="Write a simulated text/async message..."
                disabled={!canOperateSession || busy}
                className="min-h-11 flex-1 rounded-lg border border-[var(--color-border-strong)] bg-white px-3 py-2 text-sm"
              />
              <Button type="submit" variant="secondary" disabled={!canOperateSession || busy}>
                Send Simulated Message
              </Button>
            </form>
          </div>
        </div>
      </div>
    </Card>
  )
}
