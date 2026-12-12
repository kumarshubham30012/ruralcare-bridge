import { useState, type FormEvent } from 'react'
import type { ReferralRecord, ReferralStatus } from '../api/phase6Api'
import { Button } from './ui'

export interface ReferralStatusCardProps {
  referral: ReferralRecord
  busy?: boolean
  onTransition?: (
    referralId: string,
    payload: {
      toStatus: ReferralStatus
      note?: string
      appointmentDate?: string
      feedbackNotes?: string
    },
  ) => Promise<void>
}

const TRANSITION_LABELS: Record<ReferralStatus, string> = {
  created: 'Created',
  awaiting_acceptance: 'Send for Acceptance',
  accepted: 'Mark Accepted',
  appointment_scheduled: 'Schedule Appointment',
  patient_attended: 'Confirm Patient Attended',
  feedback_pending: 'Request Feedback',
  feedback_received: 'Record Feedback Received',
  closed: 'Close Referral',
}

export function ReferralStatusCard({
  referral,
  busy = false,
  onTransition,
}: ReferralStatusCardProps) {
  const [appointmentDate, setAppointmentDate] = useState('')
  const [feedbackNotes, setFeedbackNotes] = useState('')
  const [note, setNote] = useState('')

  const handleAction = async (event: FormEvent<HTMLFormElement>, toStatus: ReferralStatus) => {
    event.preventDefault()
    if (!onTransition) return
    await onTransition(referral.id, {
      toStatus,
      ...(note.trim() ? { note: note.trim() } : {}),
      ...(toStatus === 'appointment_scheduled' ? { appointmentDate } : {}),
      ...(toStatus === 'feedback_received' ? { feedbackNotes: feedbackNotes.trim() } : {}),
    })
    setNote('')
  }

  return (
    <div className="space-y-2.5 rounded-xl border border-[var(--color-border-strong)] bg-white p-3.5 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-bold text-[var(--color-ink-primary)]">
            {referral.targetFacilityName} ({referral.targetFacilityType})
          </p>
          {referral.patient ? (
            <p className="text-xs text-[var(--color-ink-secondary)]">
              Patient: {referral.patient.fullName} ({referral.patient.patientCode})
            </p>
          ) : null}
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold uppercase text-slate-900">
          {referral.status.replace(/_/g, ' ')}
        </span>
      </div>

      <p className="text-sm text-[var(--color-ink-primary)]">{referral.plainLanguageStatus}</p>

      <p className="text-xs text-[var(--color-ink-secondary)]">
        Reason: {referral.reasonCategory} · Summary: {referral.clinicalSummary}
      </p>

      {referral.appointmentDate ? (
        <p className="text-xs font-semibold text-[var(--color-brand-800)]">
          Appointment date: {referral.appointmentDate}
        </p>
      ) : null}

      {referral.feedbackNotes ? (
        <p className="rounded bg-slate-50 p-2 text-xs text-[var(--color-ink-primary)]">
          <strong>Referral feedback:</strong> {referral.feedbackNotes}
        </p>
      ) : null}

      {referral.statusHistory && referral.statusHistory.length > 0 ? (
        <details className="text-xs text-[var(--color-ink-secondary)]">
          <summary className="cursor-pointer font-semibold">
            Status history ({referral.statusHistory.length})
          </summary>
          <ul className="mt-1.5 space-y-1 pl-2">
            {referral.statusHistory.map((h) => (
              <li key={h.id}>
                {h.fromStatus ? `${h.fromStatus} -> ` : ''}
                <strong>{h.toStatus}</strong> ({h.changedByRole}) ·{' '}
                {new Date(h.changedAtServer).toLocaleString()}
                {h.note ? ` — ${h.note}` : ''}
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {onTransition && referral.allowedNextTransitions.length > 0 ? (
        <div className="space-y-2 border-t border-slate-200 pt-2">
          {referral.allowedNextTransitions.map((nextStatus) => (
            <form
              key={nextStatus}
              onSubmit={(e) => void handleAction(e, nextStatus)}
              className="flex flex-wrap items-end gap-2"
            >
              {nextStatus === 'appointment_scheduled' ? (
                <div className="flex flex-col gap-1">
                  <label
                    htmlFor={`appt-date-${referral.id}`}
                    className="text-xs font-semibold"
                  >
                    Appointment date
                  </label>
                  <input
                    id={`appt-date-${referral.id}`}
                    type="date"
                    required
                    value={appointmentDate}
                    onChange={(e) => setAppointmentDate(e.target.value)}
                    className="min-h-10 rounded border border-[var(--color-border-strong)] px-2.5 py-1 text-xs"
                  />
                </div>
              ) : null}

              {nextStatus === 'feedback_received' ? (
                <div className="flex min-w-52 flex-1 flex-col gap-1">
                  <label
                    htmlFor={`feedback-notes-${referral.id}`}
                    className="text-xs font-semibold"
                  >
                    Feedback notes
                  </label>
                  <input
                    id={`feedback-notes-${referral.id}`}
                    type="text"
                    required
                    minLength={3}
                    value={feedbackNotes}
                    onChange={(e) => setFeedbackNotes(e.target.value)}
                    placeholder="Specialist feedback summary..."
                    className="min-h-10 rounded border border-[var(--color-border-strong)] px-2.5 py-1 text-xs"
                  />
                </div>
              ) : null}

              <Button type="submit" variant="secondary" disabled={busy}>
                {TRANSITION_LABELS[nextStatus]}
              </Button>
            </form>
          ))}
        </div>
      ) : null}
    </div>
  )
}
