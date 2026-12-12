import { useState, type FormEvent } from 'react'
import type { ObservationRecord } from '../api/phase4Api'
import { Button, FormField } from './ui'

function formatObservationValue(obs: ObservationRecord): string {
  const v = obs.valueJson
  switch (obs.observationType) {
    case 'blood_pressure':
      return `Blood Pressure: ${String(v.systolic ?? '')}/${String(v.diastolic ?? '')} ${String(v.unit ?? 'mmHg')}`
    case 'temperature_c':
      return `Temperature: ${String(v.celsius ?? '')} ${String(v.unit ?? 'C')}`
    case 'spo2_pct':
      return `SpO2: ${String(v.percent ?? '')}${String(v.unit ?? '%')}`
    case 'heart_rate_bpm':
      return `Pulse: ${String(v.bpm ?? '')} ${String(v.unit ?? 'bpm')}`
    case 'resp_rate':
      return `Respiratory Rate: ${String(v.breathsPerMinute ?? '')} ${String(v.unit ?? 'breaths/min')}`
    case 'blood_glucose_mgdl':
      return `Blood Glucose: ${String(v.mgdl ?? '')} ${String(v.unit ?? 'mg/dL')}`
    case 'symptoms': {
      const tags = Array.isArray(v.tags) ? v.tags.join(', ') : ''
      const duration = v.durationDays !== undefined ? ` (${String(v.durationDays)} days)` : ''
      const notes = v.notes ? ` — ${String(v.notes)}` : ''
      return `Symptoms: ${tags || 'None'}${duration}${notes}`
    }
  }
}

export interface ObservationListProps {
  observations: ObservationRecord[]
  allowCorrection?: boolean
  onCorrectObservation?: (
    prior: ObservationRecord,
    correctedValue: Record<string, unknown>,
  ) => Promise<void>
}

export function ObservationList({
  observations,
  allowCorrection = false,
  onCorrectObservation,
}: ObservationListProps) {
  const [correctingId, setCorrectingId] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleCorrectionSubmit = async (
    event: FormEvent<HTMLFormElement>,
    prior: ObservationRecord,
  ) => {
    event.preventDefault()
    if (!onCorrectObservation) return

    const formData = new FormData(event.currentTarget)
    let correctedValue: Record<string, unknown>

    if (prior.observationType === 'blood_pressure') {
      correctedValue = {
        systolic: Number(formData.get('systolic')),
        diastolic: Number(formData.get('diastolic')),
        unit: 'mmHg',
      }
    } else if (prior.observationType === 'temperature_c') {
      correctedValue = { celsius: Number(formData.get('singleValue')), unit: 'C' }
    } else if (prior.observationType === 'spo2_pct') {
      correctedValue = { percent: Number(formData.get('singleValue')), unit: '%' }
    } else if (prior.observationType === 'heart_rate_bpm') {
      correctedValue = { bpm: Number(formData.get('singleValue')), unit: 'bpm' }
    } else if (prior.observationType === 'resp_rate') {
      correctedValue = {
        breathsPerMinute: Number(formData.get('singleValue')),
        unit: 'breaths/min',
      }
    } else if (prior.observationType === 'blood_glucose_mgdl') {
      correctedValue = { mgdl: Number(formData.get('singleValue')), unit: 'mg/dL' }
    } else {
      const notes = String(formData.get('notes') ?? '').trim()
      const existingTags = Array.isArray(prior.valueJson.tags) ? prior.valueJson.tags : []
      correctedValue = { tags: existingTags, notes }
    }

    setSubmitting(true)
    setError(null)
    try {
      await onCorrectObservation(prior, correctedValue)
      setCorrectingId(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save correction')
    } finally {
      setSubmitting(false)
    }
  }

  if (observations.length === 0) {
    return <p className="text-sm text-[var(--color-ink-secondary)]">No observations recorded.</p>
  }

  return (
    <ul className="space-y-2.5">
      {observations.map((obs) => (
        <li
          key={obs.id}
          className="rounded-lg border border-[var(--color-border-strong)] bg-white p-3 text-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold text-[var(--color-ink-primary)]">
              {formatObservationValue(obs)}
            </p>
            {allowCorrection && onCorrectObservation ? (
              <Button
                variant="ghost"
                onClick={() => setCorrectingId(correctingId === obs.id ? null : obs.id)}
              >
                {correctingId === obs.id ? 'Cancel' : 'Add correction'}
              </Button>
            ) : null}
          </div>

          <p className="mt-1 text-xs text-[var(--color-ink-secondary)]">
            Recorded: {new Date(obs.clientCreatedAt).toLocaleString()} · Device: {obs.deviceId}
            {obs.supersedesObservationId
              ? ` · Supersedes observation ${obs.supersedesObservationId.slice(0, 8)}`
              : ''}
          </p>

          {correctingId === obs.id ? (
            <form
              onSubmit={(event) => void handleCorrectionSubmit(event, obs)}
              className="mt-3 space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3"
            >
              <p className="text-xs font-semibold text-slate-700">
                Correction appends a new row (original row remains intact):
              </p>

              {obs.observationType === 'blood_pressure' ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  <FormField
                    id={`corr-sys-${obs.id}`}
                    name="systolic"
                    type="number"
                    required
                    label="Corrected systolic (mmHg)"
                  />
                  <FormField
                    id={`corr-dia-${obs.id}`}
                    name="diastolic"
                    type="number"
                    required
                    label="Corrected diastolic (mmHg)"
                  />
                </div>
              ) : obs.observationType === 'symptoms' ? (
                <FormField
                  id={`corr-notes-${obs.id}`}
                  name="notes"
                  type="text"
                  required
                  label="Corrected symptom notes"
                />
              ) : (
                <FormField
                  id={`corr-val-${obs.id}`}
                  name="singleValue"
                  type="number"
                  step="any"
                  required
                  label={`Corrected ${obs.observationType}`}
                />
              )}

              {error ? <p className="text-xs font-semibold text-red-800">{error}</p> : null}

              <Button type="submit" loading={submitting}>
                Save Correction Row
              </Button>
            </form>
          ) : null}
        </li>
      ))}
    </ul>
  )
}
