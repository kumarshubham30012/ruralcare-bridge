import { useState, type FormEvent } from 'react'
import type { DoctorCaseDetail } from '../../api/doctorApi'
import type {
  ReferralFacilityType,
  ReferralStatus,
} from '../../api/phase6Api'
import { ReferralStatusCard } from '../ReferralStatusCard'
import { Button, Card, FormField } from '../ui'

export interface DoctorReferralAndFollowUpPanelProps {
  detail: DoctorCaseDetail
  busy: boolean
  onCreateReferral: (payload: {
    targetFacilityType: ReferralFacilityType
    targetFacilityName: string
    reasonCategory: string
    clinicalSummary: string
  }) => Promise<void>
  onTransitionReferral: (
    referralId: string,
    payload: {
      toStatus: ReferralStatus
      note?: string
      appointmentDate?: string
      feedbackNotes?: string
    },
  ) => Promise<void>
  onScheduleFollowUp: (payload: {
    scheduledDate: string
    instructions: string
  }) => Promise<void>
  onCompleteFollowUp: (followUpId: string) => Promise<void>
}

export function DoctorReferralAndFollowUpPanel({
  detail,
  busy,
  onCreateReferral,
  onTransitionReferral,
  onScheduleFollowUp,
  onCompleteFollowUp,
}: DoctorReferralAndFollowUpPanelProps) {
  const canCreate =
    detail.consultation.status === 'in_consultation' ||
    detail.consultation.status === 'completed' ||
    detail.consultation.status === 'referred'

  const [targetFacilityType, setTargetFacilityType] =
    useState<ReferralFacilityType>('District_Hospital')
  const [targetFacilityName, setTargetFacilityName] = useState('')
  const [reasonCategory, setReasonCategory] = useState('specialist_review')
  const [clinicalSummary, setClinicalSummary] = useState('')

  const [scheduledDate, setScheduledDate] = useState('')
  const [instructions, setInstructions] = useState('')

  const referrals = detail.referrals ?? []
  const followUps = detail.followUps ?? []

  const handleReferralSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    await onCreateReferral({
      targetFacilityType,
      targetFacilityName: targetFacilityName.trim(),
      reasonCategory: reasonCategory.trim(),
      clinicalSummary: clinicalSummary.trim(),
    })
    setTargetFacilityName('')
    setClinicalSummary('')
  }

  const handleFollowUpSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    await onScheduleFollowUp({
      scheduledDate,
      instructions: instructions.trim(),
    })
    setScheduledDate('')
    setInstructions('')
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card
        title="Referrals (State Machine)"
        subtitle="Starts in 'created' state; never auto-closed."
      >
        <form onSubmit={(e) => void handleReferralSubmit(e)} className="space-y-3">
          <FormField id="ref-facility-type" label="Target facility tier">
            <select
              id="ref-facility-type"
              value={targetFacilityType}
              onChange={(e) => setTargetFacilityType(e.target.value as ReferralFacilityType)}
              disabled={!canCreate || busy}
              className="min-h-11 w-full rounded-lg border border-[var(--color-border-strong)] bg-white px-3 py-2 text-sm"
            >
              <option value="PHC">PHC</option>
              <option value="CHC">CHC</option>
              <option value="District_Hospital">District Hospital</option>
              <option value="Emergency">Emergency</option>
            </select>
          </FormField>

          <FormField
            id="ref-facility-name"
            label="Target facility name (fictional)"
            required
            value={targetFacilityName}
            onChange={(e) => setTargetFacilityName(e.target.value)}
            disabled={!canCreate || busy}
            placeholder="e.g. Demo District Hospital Nabha"
          />

          <FormField
            id="ref-reason-category"
            label="Reason category"
            required
            value={reasonCategory}
            onChange={(e) => setReasonCategory(e.target.value)}
            disabled={!canCreate || busy}
          />

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="ref-clinical-summary"
              className="text-sm font-semibold text-[var(--color-ink-primary)]"
            >
              Referral clinical summary (min 15 characters)
            </label>
            <textarea
              id="ref-clinical-summary"
              rows={3}
              required
              minLength={15}
              value={clinicalSummary}
              onChange={(e) => setClinicalSummary(e.target.value)}
              disabled={!canCreate || busy}
              placeholder="Summarize findings and reason for referral..."
              className="w-full rounded-lg border border-[var(--color-border-strong)] bg-white px-3.5 py-2 text-sm"
            />
          </div>

          <Button type="submit" disabled={!canCreate || busy}>
            Create Referral
          </Button>
        </form>

        {referrals.length > 0 ? (
          <div className="mt-4 space-y-3">
            {referrals.map((ref) => (
              <ReferralStatusCard
                key={ref.id}
                referral={ref}
                busy={busy}
                onTransition={onTransitionReferral}
              />
            ))}
          </div>
        ) : null}
      </Card>

      <Card
        title="Follow-Up Tasks"
        subtitle="Missed status is computed when listed, not stored."
      >
        <form onSubmit={(e) => void handleFollowUpSubmit(e)} className="space-y-3">
          <FormField
            id="followup-date"
            type="date"
            label="Follow-up date"
            required
            value={scheduledDate}
            onChange={(e) => setScheduledDate(e.target.value)}
            disabled={!canCreate || busy}
          />

          <div className="flex flex-col gap-1.5">
            <label
              htmlFor="followup-instructions"
              className="text-sm font-semibold text-[var(--color-ink-primary)]"
            >
              Follow-up instructions
            </label>
            <textarea
              id="followup-instructions"
              rows={3}
              required
              minLength={3}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              disabled={!canCreate || busy}
              placeholder="Plain-language follow-up plan..."
              className="w-full rounded-lg border border-[var(--color-border-strong)] bg-white px-3.5 py-2 text-sm"
            />
          </div>

          <Button type="submit" disabled={!canCreate || busy}>
            Schedule Follow-Up
          </Button>
        </form>

        {followUps.length > 0 ? (
          <ul className="mt-4 space-y-2.5">
            {followUps.map((fu) => (
              <li
                key={fu.id}
                className="rounded-lg border border-[var(--color-border-strong)] bg-white p-3 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold">{fu.scheduledDate}</span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                      fu.computedStatus === 'missed'
                        ? 'bg-red-100 text-red-900'
                        : fu.computedStatus === 'completed'
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'bg-amber-100 text-amber-950'
                    }`}
                  >
                    {fu.computedStatus}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--color-ink-secondary)]">
                  {fu.plainLanguageStatus}
                </p>
                <p className="mt-1 text-sm">{fu.instructions}</p>
                {fu.computedStatus !== 'completed' ? (
                  <div className="mt-2">
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => void onCompleteFollowUp(fu.id)}
                    >
                      Mark Follow-Up Completed
                    </Button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : null}
      </Card>
    </div>
  )
}
