import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { DoctorCaseDetail } from '../../api/doctorApi'
import { ObservationList } from '../ObservationList'
import { Button, Card } from '../ui'

export interface DoctorAiDraftPanelProps {
  detail: DoctorCaseDetail
  busy: boolean
  onGenerateDraft: () => Promise<void>
  onApproveDraft: (payload: {
    assessmentNotes: string
    adviceAndPrescription: string
    reviewNotes?: string
    finalizeConsultation: boolean
  }) => Promise<void>
  onRejectDraft: (reviewNotes: string) => Promise<void>
}

export function DoctorAiDraftPanel({
  detail,
  busy,
  onGenerateDraft,
  onApproveDraft,
  onRejectDraft,
}: DoctorAiDraftPanelProps) {
  const { t } = useTranslation()
  const { aiDraft, observations, consultation, doctorNote } = detail

  const [assessmentNotes, setAssessmentNotes] = useState('')
  const [adviceAndPrescription, setAdviceAndPrescription] = useState('')
  const [reviewNotes, setReviewNotes] = useState('')
  const [finalizeConsultation, setFinalizeConsultation] = useState(false)
  const [rejectNotes, setRejectNotes] = useState('')
  const [showReject, setShowReject] = useState(false)

  const isInConsultation = consultation.status === 'in_consultation'
  const canApprove =
    isInConsultation && aiDraft?.status === 'draft' && doctorNote === null

  const handleApproveSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    await onApproveDraft({
      assessmentNotes: assessmentNotes.trim(),
      adviceAndPrescription: adviceAndPrescription.trim(),
      ...(reviewNotes.trim() ? { reviewNotes: reviewNotes.trim() } : {}),
      finalizeConsultation,
    })
  }

  const handleRejectSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    await onRejectDraft(rejectNotes.trim())
    setShowReject(false)
    setRejectNotes('')
  }

  return (
    <Card title={t('doctor.aiPanelTitle')} subtitle={t('doctor.aiPanelSubtitle')}>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-amber-200 px-2.5 py-1 text-xs font-extrabold uppercase text-amber-950">
              DRAFT
            </span>
            <span className="rounded bg-indigo-100 px-2.5 py-1 text-xs font-extrabold uppercase text-indigo-950">
              SIMULATED
            </span>
            {aiDraft ? (
              <span className="rounded bg-slate-100 px-2.5 py-1 text-xs font-bold uppercase text-slate-900">
                Status: {aiDraft.status}
              </span>
            ) : null}
          </div>

          {(!aiDraft || aiDraft.status !== 'approved') && (
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => void onGenerateDraft()}
            >
              {aiDraft ? t('doctor.aiRefreshButton') : t('doctor.aiGenerateButton')}
            </Button>
          )}
        </div>

        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-[var(--color-border-strong)] bg-white p-3.5">
            <h3 className="mb-2 text-sm font-bold text-[var(--color-ink-primary)]">
              {t('doctor.aiSourceHeading')} ({observations.length})
            </h3>
            <p className="mb-2 text-xs text-[var(--color-ink-secondary)]">
              Chief complaint: {consultation.chiefComplaintSummary}
            </p>
            <ObservationList observations={observations} />
          </div>

          <div className="rounded-xl border-2 border-dashed border-amber-500 bg-amber-50 p-3.5 text-amber-950">
            <p className="text-xs font-extrabold uppercase tracking-wide">
              {t('doctor.aiDraftHeading')}
            </p>

            {!aiDraft ? (
              <p className="mt-2 text-sm">
                No AI draft generated yet. Click &ldquo;{t('doctor.aiGenerateButton')}&rdquo; to
                build a deterministic simulated summary from stored observations.
              </p>
            ) : (
              <div className="mt-2 space-y-2.5 text-sm">
                <p className="text-xs font-semibold italic">{aiDraft.disclaimer}</p>
                <pre className="whitespace-pre-wrap rounded bg-white/80 p-2.5 font-sans text-xs text-slate-900">
                  {aiDraft.structuredSummary}
                </pre>

                {aiDraft.missingInfo.length > 0 ? (
                  <div className="text-xs">
                    <p className="font-bold">{t('doctor.aiMissingHeading')}:</p>
                    <ul className="list-disc pl-4">
                      {aiDraft.missingInfo.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {aiDraft.warningFlags.length > 0 ? (
                  <div className="rounded border border-amber-600 bg-amber-100 p-2 text-xs font-semibold">
                    <p>{t('doctor.aiWarningHeading')}:</p>
                    <ul className="list-disc pl-4">
                      {aiDraft.warningFlags.map((flag) => (
                        <li key={flag}>{flag}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <p className="text-[11px] text-amber-900">
                  Linked source observations: {aiDraft.sourceObservationIds.length} · Adapter:{' '}
                  {aiDraft.adapterName}
                </p>

                {aiDraft.status === 'approved' ? (
                  <p className="rounded bg-emerald-100 p-2 text-xs font-bold text-emerald-950">
                    {t('doctor.aiApprovedProvenance')}
                  </p>
                ) : null}

                {aiDraft.status === 'rejected' ? (
                  <p className="rounded bg-red-100 p-2 text-xs font-bold text-red-900">
                    {t('doctor.aiRejectedBadge')}
                    {aiDraft.reviewNotes ? `: ${aiDraft.reviewNotes}` : ''}
                  </p>
                ) : null}
              </div>
            )}
          </div>
        </div>

        {canApprove ? (
          <div className="space-y-3 rounded-xl border border-slate-300 bg-slate-50 p-4">
            <h3 className="text-sm font-bold text-[var(--color-ink-primary)]">
              {t('doctor.aiApproveHeading')}
            </h3>
            <p className="text-xs text-[var(--color-ink-secondary)]">
              Author your own clinical note below to approve this draft. Approval creates a new row
              in doctor_notes linked to the draft and leaves the original draft unchanged.
            </p>

            <form onSubmit={(e) => void handleApproveSubmit(e)} className="space-y-2.5">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="ai-approve-assessment"
                  className="text-xs font-semibold text-[var(--color-ink-primary)]"
                >
                  Doctor-authored clinical assessment (new note)
                </label>
                <textarea
                  id="ai-approve-assessment"
                  rows={3}
                  required
                  minLength={3}
                  value={assessmentNotes}
                  onChange={(e) => setAssessmentNotes(e.target.value)}
                  disabled={busy}
                  placeholder="Enter doctor clinical assessment explicitly..."
                  className="w-full rounded-lg border border-[var(--color-border-strong)] bg-white px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="ai-approve-advice"
                  className="text-xs font-semibold text-[var(--color-ink-primary)]"
                >
                  Doctor plain-language advice
                </label>
                <textarea
                  id="ai-approve-advice"
                  rows={2}
                  value={adviceAndPrescription}
                  onChange={(e) => setAdviceAndPrescription(e.target.value)}
                  disabled={busy}
                  placeholder="Optional plain-language care advice..."
                  className="w-full rounded-lg border border-[var(--color-border-strong)] bg-white px-3 py-2 text-sm"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="ai-approve-review-notes"
                  className="text-xs font-semibold text-[var(--color-ink-primary)]"
                >
                  Draft review note (optional)
                </label>
                <input
                  id="ai-approve-review-notes"
                  type="text"
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  disabled={busy}
                  placeholder="e.g. Verified against vitals"
                  className="min-h-10 rounded-lg border border-[var(--color-border-strong)] bg-white px-3 py-1.5 text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-[var(--color-ink-primary)]">
                <input
                  type="checkbox"
                  checked={finalizeConsultation}
                  onChange={(e) => setFinalizeConsultation(e.target.checked)}
                  disabled={busy}
                />
                <span>Mark consultation completed on approval</span>
              </label>

              <div className="flex flex-wrap gap-2 pt-1">
                <Button type="submit" disabled={busy}>
                  {t('doctor.aiApproveButton')}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={busy}
                  onClick={() => setShowReject((prev) => !prev)}
                >
                  {t('doctor.aiRejectButton')}
                </Button>
              </div>
            </form>

            {showReject ? (
              <form
                onSubmit={(e) => void handleRejectSubmit(e)}
                className="space-y-2 rounded-lg border border-red-300 bg-red-50 p-3"
              >
                <label htmlFor="ai-reject-reason" className="block text-xs font-semibold text-red-950">
                  Reason for rejecting draft (min 3 characters)
                </label>
                <input
                  id="ai-reject-reason"
                  type="text"
                  required
                  minLength={3}
                  value={rejectNotes}
                  onChange={(e) => setRejectNotes(e.target.value)}
                  disabled={busy}
                  className="min-h-10 w-full rounded border border-red-300 bg-white px-3 py-1.5 text-sm"
                />
                <Button type="submit" variant="secondary" disabled={busy}>
                  Confirm Reject Draft
                </Button>
              </form>
            ) : null}
          </div>
        ) : null}
      </div>
    </Card>
  )
}
