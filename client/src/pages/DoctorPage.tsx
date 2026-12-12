import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  acceptConsultation,
  approveAiDraft,
  generateAiDraft,
  getDoctorAvailability,
  getDoctorCaseDetail,
  getDoctorQueue,
  rejectAiDraft,
  rejectConsultation,
  saveDemoPrescription,
  saveDoctorNote,
  selectConsultationMode,
  sendDoctorMessage,
  updateDoctorAvailability,
  updateSimulatedSessionStatus,
  type ConsultationMode,
  type ConsultationStatus,
  type DemoMedicationItem,
  type DoctorAvailabilityStatus,
  type DoctorCaseDetail,
  type DoctorQueueItem,
  type SimulatedSessionStatus,
} from '../api/doctorApi'
import { newClientUuid } from '../api/phase4Api'
import {
  completeFollowUp,
  createReferral,
  scheduleFollowUp,
  transitionReferral,
  type ReferralFacilityType,
  type ReferralStatus,
} from '../api/phase6Api'
import { ObservationList } from '../components/ObservationList'
import { DoctorAiDraftPanel } from '../components/doctor/DoctorAiDraftPanel'
import { DoctorNotesAndPrescription } from '../components/doctor/DoctorNotesAndPrescription'
import { DoctorReferralAndFollowUpPanel } from '../components/doctor/DoctorReferralAndFollowUpPanel'
import { SimulatedSessionPanel } from '../components/doctor/SimulatedSessionPanel'
import { Banner, Button, Card, EmptyState, ErrorState, Spinner, StatusBadge } from '../components/ui'

function mapStatusBadge(status: ConsultationStatus): 'pending' | 'synced' | 'needs_review' {
  if (status === 'completed') return 'synced'
  if (status === 'awaiting_doctor_review' || status === 'cancelled') return 'needs_review'
  return 'pending'
}

export function DoctorPage() {
  const { t } = useTranslation()

  const [availability, setAvailability] = useState<DoctorAvailabilityStatus>('available')
  const [availabilityUpdatedAt, setAvailabilityUpdatedAt] = useState<string | null>(null)
  const [statusFilter, setStatusFilter] = useState<'all' | ConsultationStatus>('all')
  const [queue, setQueue] = useState<DoctorQueueItem[]>([])
  const [selectedConsultId, setSelectedConsultId] = useState<string | null>(null)
  const [caseDetail, setCaseDetail] = useState<DoctorCaseDetail | null>(null)

  const [loadingQueue, setLoadingQueue] = useState(true)
  const [loadingCase, setLoadingCase] = useState(false)
  const [actionBusy, setActionBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [rejectReason, setRejectReason] = useState('')
  const [showRejectForm, setShowRejectForm] = useState(false)

  const refreshQueue = useCallback(
    async (filter: 'all' | ConsultationStatus = statusFilter) => {
      setLoadingQueue(true)
      try {
        const items = await getDoctorQueue(filter === 'all' ? undefined : filter)
        setQueue(items)
        setSelectedConsultId((current) => {
          if (current && items.some((i) => i.id === current)) return current
          return items[0]?.id ?? null
        })
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load consultation queue')
      } finally {
        setLoadingQueue(false)
      }
    },
    [statusFilter],
  )

  const loadCase = useCallback(async (consultId: string | null) => {
    if (!consultId) {
      setCaseDetail(null)
      return
    }
    setLoadingCase(true)
    try {
      const detail = await getDoctorCaseDetail(consultId)
      setCaseDetail(detail)
      setShowRejectForm(false)
      setRejectReason('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load consultation detail')
    } finally {
      setLoadingCase(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const [avail, items] = await Promise.all([getDoctorAvailability(), getDoctorQueue()])
        if (!active) return
        setAvailability(avail.availabilityStatus)
        setAvailabilityUpdatedAt(avail.availabilityUpdatedAt)
        setQueue(items)
        setSelectedConsultId(items[0]?.id ?? null)
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load doctor workspace')
        }
      } finally {
        if (active) setLoadingQueue(false)
      }
    })()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!selectedConsultId) {
      return
    }
    let active = true
    void (async () => {
      try {
        const detail = await getDoctorCaseDetail(selectedConsultId)
        if (!active) return
        setCaseDetail(detail)
        setShowRejectForm(false)
        setRejectReason('')
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load consultation detail')
        }
      } finally {
        if (active) setLoadingCase(false)
      }
    })()
    return () => {
      active = false
    }
  }, [selectedConsultId])

  const handleAvailabilityChange = async (nextStatus: DoctorAvailabilityStatus) => {
    setActionBusy(true)
    setError(null)
    setFeedback(null)
    try {
      const updated = await updateDoctorAvailability(nextStatus)
      setAvailability(updated.availabilityStatus)
      setAvailabilityUpdatedAt(updated.availabilityUpdatedAt)
      setFeedback(`Availability updated to ${updated.availabilityStatus}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update availability')
    } finally {
      setActionBusy(false)
    }
  }

  const handleFilterChange = async (nextFilter: 'all' | ConsultationStatus) => {
    setStatusFilter(nextFilter)
    setError(null)
    await refreshQueue(nextFilter)
  }

  const handleAccept = async (consultId: string) => {
    setActionBusy(true)
    setError(null)
    setFeedback(null)
    try {
      await acceptConsultation(consultId)
      await Promise.all([refreshQueue(), loadCase(consultId)])
      setFeedback('Consultation accepted and assigned to your active queue.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to accept consultation')
    } finally {
      setActionBusy(false)
    }
  }

  const handleReject = async (event: FormEvent<HTMLFormElement>, consultId: string) => {
    event.preventDefault()
    setActionBusy(true)
    setError(null)
    setFeedback(null)
    try {
      await rejectConsultation(consultId, rejectReason.trim())
      setShowRejectForm(false)
      setRejectReason('')
      await Promise.all([refreshQueue(), loadCase(consultId)])
      setFeedback('Consultation rejected and marked cancelled.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reject consultation')
    } finally {
      setActionBusy(false)
    }
  }

  const handleSelectMode = async (mode: ConsultationMode) => {
    if (!caseDetail) return
    setActionBusy(true)
    setError(null)
    setFeedback(null)
    try {
      await selectConsultationMode(caseDetail.consultation.id, mode)
      await Promise.all([refreshQueue(), loadCase(caseDetail.consultation.id)])
      setFeedback(`Consultation mode set to ${mode}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to select consultation mode')
    } finally {
      setActionBusy(false)
    }
  }

  const handleSessionStatus = async (
    simulatedSessionStatus: SimulatedSessionStatus,
    consultationStatus?: 'in_consultation' | 'completed',
  ) => {
    if (!caseDetail) return
    setActionBusy(true)
    setError(null)
    setFeedback(null)
    try {
      await updateSimulatedSessionStatus(
        caseDetail.consultation.id,
        simulatedSessionStatus,
        consultationStatus,
      )
      await Promise.all([refreshQueue(), loadCase(caseDetail.consultation.id)])
      setFeedback(`Simulated session updated (${simulatedSessionStatus}).`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update simulated session')
    } finally {
      setActionBusy(false)
    }
  }

  const handleSendMessage = async (messageText: string) => {
    if (!caseDetail) return
    setActionBusy(true)
    setError(null)
    try {
      await sendDoctorMessage(caseDetail.consultation.id, {
        id: newClientUuid(),
        messageText,
        clientCreatedAt: new Date().toISOString(),
      })
      await loadCase(caseDetail.consultation.id)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send simulated message')
    } finally {
      setActionBusy(false)
    }
  }

  const handleSaveNote = async (payload: {
    assessmentNotes: string
    adviceAndPrescription: string
    finalizeConsultation: boolean
  }) => {
    if (!caseDetail) return
    setActionBusy(true)
    setError(null)
    setFeedback(null)
    try {
      await saveDoctorNote(caseDetail.consultation.id, Boolean(caseDetail.doctorNote), payload)
      await Promise.all([refreshQueue(), loadCase(caseDetail.consultation.id)])
      setFeedback('Clinical note saved separately from observations.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save clinical note')
    } finally {
      setActionBusy(false)
    }
  }

  const handleSavePrescription = async (payload: {
    medications: DemoMedicationItem[]
    generalAdvice: string
  }) => {
    if (!caseDetail) return
    setActionBusy(true)
    setError(null)
    setFeedback(null)
    try {
      await saveDemoPrescription(
        caseDetail.consultation.id,
        Boolean(caseDetail.demoPrescription),
        payload,
      )
      await Promise.all([refreshQueue(), loadCase(caseDetail.consultation.id)])
      setFeedback('DEMO prescription saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save DEMO prescription')
    } finally {
      setActionBusy(false)
    }
  }

  const handleCreateReferral = async (payload: {
    targetFacilityType: ReferralFacilityType
    targetFacilityName: string
    reasonCategory: string
    clinicalSummary: string
  }) => {
    if (!caseDetail) return
    setActionBusy(true)
    setError(null)
    setFeedback(null)
    try {
      await createReferral({
        consultationRequestId: caseDetail.consultation.id,
        ...payload,
      })
      await Promise.all([refreshQueue(), loadCase(caseDetail.consultation.id)])
      setFeedback('Referral created in "created" state.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create referral')
    } finally {
      setActionBusy(false)
    }
  }

  const handleTransitionReferral = async (
    referralId: string,
    payload: {
      toStatus: ReferralStatus
      note?: string
      appointmentDate?: string
      feedbackNotes?: string
    },
  ) => {
    if (!caseDetail) return
    setActionBusy(true)
    setError(null)
    setFeedback(null)
    try {
      await transitionReferral(referralId, payload)
      await Promise.all([refreshQueue(), loadCase(caseDetail.consultation.id)])
      setFeedback(`Referral transitioned to ${payload.toStatus}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update referral')
    } finally {
      setActionBusy(false)
    }
  }

  const handleScheduleFollowUp = async (payload: {
    scheduledDate: string
    instructions: string
  }) => {
    if (!caseDetail) return
    setActionBusy(true)
    setError(null)
    setFeedback(null)
    try {
      await scheduleFollowUp({
        consultationRequestId: caseDetail.consultation.id,
        ...payload,
      })
      await loadCase(caseDetail.consultation.id)
      setFeedback('Follow-up scheduled.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to schedule follow-up')
    } finally {
      setActionBusy(false)
    }
  }

  const handleCompleteFollowUp = async (followUpId: string) => {
    if (!caseDetail) return
    setActionBusy(true)
    setError(null)
    setFeedback(null)
    try {
      await completeFollowUp(followUpId)
      await loadCase(caseDetail.consultation.id)
      setFeedback('Follow-up marked completed.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete follow-up')
    } finally {
      setActionBusy(false)
    }
  }

  const handleGenerateAiDraft = async () => {
    if (!caseDetail) return
    setActionBusy(true)
    setError(null)
    setFeedback(null)
    try {
      await generateAiDraft(caseDetail.consultation.id)
      await loadCase(caseDetail.consultation.id)
      setFeedback('Simulated AI draft generated for doctor review.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate AI draft')
    } finally {
      setActionBusy(false)
    }
  }

  const handleApproveAiDraft = async (payload: {
    assessmentNotes: string
    adviceAndPrescription: string
    reviewNotes?: string
    finalizeConsultation: boolean
  }) => {
    if (!caseDetail) return
    setActionBusy(true)
    setError(null)
    setFeedback(null)
    try {
      await approveAiDraft(caseDetail.consultation.id, payload)
      await Promise.all([refreshQueue(), loadCase(caseDetail.consultation.id)])
      setFeedback('AI draft approved and linked to new clinical note.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to approve AI draft')
    } finally {
      setActionBusy(false)
    }
  }

  const handleRejectAiDraft = async (reviewNotes: string) => {
    if (!caseDetail) return
    setActionBusy(true)
    setError(null)
    setFeedback(null)
    try {
      await rejectAiDraft(caseDetail.consultation.id, reviewNotes)
      await loadCase(caseDetail.consultation.id)
      setFeedback('AI draft marked rejected.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reject AI draft')
    } finally {
      setActionBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <Banner variant="demo" title={t('banners.demoTitle')}>
        {t('banners.demoBody')} · {t('auth.demoVerificationHeading')}.
      </Banner>

      <Banner variant="simulated" title={t('banners.simulatedTitle')}>
        {t('banners.simulatedBody')}
      </Banner>

      <Card title={t('doctor.title')} subtitle={t('doctor.subtitle')}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-sm font-semibold text-[var(--color-ink-primary)]">
              {t('doctor.availabilityHeading')}: <span className="uppercase">{availability}</span>
            </p>
            {availabilityUpdatedAt ? (
              <p className="text-xs text-[var(--color-ink-secondary)]">
                Updated: {new Date(availabilityUpdatedAt).toLocaleString()}
              </p>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-2">
            {(['available', 'busy', 'offline'] as const).map((state) => (
              <Button
                key={state}
                variant={availability === state ? 'primary' : 'secondary'}
                aria-pressed={availability === state}
                disabled={actionBusy}
                onClick={() => void handleAvailabilityChange(state)}
              >
                {state.charAt(0).toUpperCase() + state.slice(1)}
              </Button>
            ))}
          </div>
        </div>
      </Card>

      {error ? (
        <ErrorState
          title="Doctor workspace action failed"
          message={error}
          onRetry={() => void refreshQueue()}
        />
      ) : null}

      {feedback ? (
        <div
          role="status"
          className="rounded-lg border border-emerald-400 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-950"
        >
          {feedback}
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-5">
          <Card title={t('doctor.queueHeading')}>
            <div className="mb-3 flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'awaiting_doctor_review', label: 'Awaiting' },
                  { id: 'in_consultation', label: 'In Consultation' },
                  { id: 'completed', label: 'Completed' },
                  { id: 'cancelled', label: 'Cancelled' },
                ] as const
              ).map((tab) => (
                <Button
                  key={tab.id}
                  variant={statusFilter === tab.id ? 'primary' : 'secondary'}
                  onClick={() => void handleFilterChange(tab.id)}
                >
                  {tab.label}
                </Button>
              ))}
            </div>

            {loadingQueue ? (
              <Spinner label="Loading doctor queue..." />
            ) : queue.length === 0 ? (
              <EmptyState
                title="No consultation requests"
                description="Requests submitted by patients or health workers will appear here."
              />
            ) : (
              <ul className="space-y-3">
                {queue.map((item) => {
                  const selected = item.id === selectedConsultId
                  return (
                    <li
                      key={item.id}
                      className={`rounded-xl border p-3.5 ${
                        selected
                          ? 'border-[var(--color-accent)] bg-sky-50/70'
                          : 'border-[var(--color-border-strong)] bg-white'
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-[var(--color-ink-primary)]">
                            {item.patient.fullName} ({item.patient.patientCode})
                          </p>
                          <p className="text-xs text-[var(--color-ink-secondary)]">
                            {item.patient.villageLocality} · Age {item.patient.ageYears} ·{' '}
                            {item.patient.sex}
                          </p>
                        </div>
                        <StatusBadge status={mapStatusBadge(item.status)} />
                      </div>

                      <p className="mt-2 text-sm text-[var(--color-ink-primary)]">
                        {item.chiefComplaintSummary}
                      </p>

                      <p className="mt-1 text-xs text-[var(--color-ink-secondary)]">
                        Status: {item.status} · Network hint: {item.clientNetworkHint ?? 'unknown'}{' '}
                        · Observations: {item.observationCount}
                      </p>

                      {item.emergencyWarningShown ? (
                        <p className="mt-1.5 text-xs font-bold text-red-800">
                          Worker emergency care flag recorded
                        </p>
                      ) : null}

                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          variant={selected ? 'primary' : 'secondary'}
                          onClick={() => {
                            if (item.id !== selectedConsultId) {
                              setLoadingCase(true)
                              setSelectedConsultId(item.id)
                            }
                          }}
                        >
                          {selected ? 'Viewing Case' : 'Open Case'}
                        </Button>
                        {item.status === 'awaiting_doctor_review' ? (
                          <Button
                            variant="secondary"
                            disabled={actionBusy}
                            onClick={() => void handleAccept(item.id)}
                          >
                            Accept
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-5 lg:col-span-7">
          {loadingCase ? (
            <Card title="Case Details">
              <Spinner label="Loading patient history and observations..." />
            </Card>
          ) : !caseDetail ? (
            <Card title="Case Details">
              <EmptyState
                title="Select a consultation request"
                description="Choose a case from the queue to inspect patient history, observations, and simulated session controls."
              />
            </Card>
          ) : (
            <>
              <Card
                title={`Case: ${caseDetail.patient.fullName} (${caseDetail.patient.patientCode})`}
                subtitle={`Status: ${caseDetail.consultation.status} · Consent ${caseDetail.latestConsent.consentVersion} (${caseDetail.latestConsent.consentGiven ? 'Given' : 'Withdrawn'})`}
              >
                <div className="space-y-4">
                  <div className="grid gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm sm:grid-cols-2">
                    <p>
                      <strong>Age / Sex:</strong> {caseDetail.patient.ageYears} /{' '}
                      {caseDetail.patient.sex}
                    </p>
                    <p>
                      <strong>Locality:</strong> {caseDetail.patient.villageLocality}
                    </p>
                    <p>
                      <strong>Language:</strong> {caseDetail.patient.preferredLanguage}
                    </p>
                    <p>
                      <strong>Chief complaint:</strong> {caseDetail.consultation.chiefComplaintSummary}
                    </p>
                  </div>

                  {caseDetail.consultation.emergencyWarningShown ? (
                    <Banner variant="emergency" title={t('banners.emergencyTitle')}>
                      {t('banners.emergencyBody')}
                    </Banner>
                  ) : null}

                  {caseDetail.consultation.status === 'cancelled' &&
                  caseDetail.consultation.rejectionReason ? (
                    <div className="rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm text-amber-950">
                      <strong>Rejected reason:</strong> {caseDetail.consultation.rejectionReason}
                    </div>
                  ) : null}

                  {(caseDetail.consultation.status === 'awaiting_doctor_review' ||
                    caseDetail.consultation.status === 'in_consultation') && (
                    <div className="flex flex-wrap items-center gap-2">
                      {caseDetail.consultation.status === 'awaiting_doctor_review' ? (
                        <Button
                          disabled={actionBusy}
                          onClick={() => void handleAccept(caseDetail.consultation.id)}
                        >
                          Accept Consultation
                        </Button>
                      ) : null}
                      <Button
                        variant="secondary"
                        disabled={actionBusy}
                        onClick={() => setShowRejectForm((prev) => !prev)}
                      >
                        {showRejectForm ? 'Cancel Reject' : 'Reject Consultation'}
                      </Button>
                    </div>
                  )}

                  {showRejectForm ? (
                    <form
                      onSubmit={(e) => void handleReject(e, caseDetail.consultation.id)}
                      className="space-y-2 rounded-lg border border-red-300 bg-red-50/70 p-3"
                    >
                      <label
                        htmlFor="reject-reason-input"
                        className="block text-sm font-semibold text-red-950"
                      >
                        Rejection reason (required, 3-300 characters)
                      </label>
                      <input
                        id="reject-reason-input"
                        type="text"
                        required
                        minLength={3}
                        maxLength={300}
                        value={rejectReason}
                        onChange={(e) => setRejectReason(e.target.value)}
                        placeholder="e.g. Outside demo clinic hours; advise in-person care"
                        className="min-h-11 w-full rounded-lg border border-red-300 bg-white px-3 py-2 text-sm"
                      />
                      <Button type="submit" disabled={actionBusy}>
                        Confirm Reject
                      </Button>
                    </form>
                  ) : null}

                  <div>
                    <h3 className="mb-2 text-sm font-bold text-[var(--color-ink-primary)]">
                      Symptoms, Worker Observations & Vitals
                    </h3>
                    <ObservationList observations={caseDetail.observations} />
                  </div>

                  <div>
                    <h3 className="mb-2 text-sm font-bold text-[var(--color-ink-primary)]">
                      Simulated Attachment Metadata
                    </h3>
                    {caseDetail.consultation.simulatedAttachments.length === 0 ? (
                      <p className="text-sm text-[var(--color-ink-secondary)]">
                        No simulated attachment metadata recorded.
                      </p>
                    ) : (
                      <ul className="space-y-1.5 text-sm">
                        {caseDetail.consultation.simulatedAttachments.map((att, idx) => (
                          <li
                            key={`${att.filename}-${idx}`}
                            className="flex items-center justify-between rounded border border-slate-200 bg-white px-3 py-2"
                          >
                            <span>
                              {att.filename} ({att.type}, {att.size} bytes)
                            </span>
                            <span className="rounded bg-indigo-100 px-2 py-0.5 text-xs font-bold text-indigo-900">
                              SIMULATED METADATA
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  <div>
                    <h3 className="mb-2 text-sm font-bold text-[var(--color-ink-primary)]">
                      Patient History ({caseDetail.patientHistory.length} prior visits)
                    </h3>
                    {caseDetail.patientHistory.length === 0 ? (
                      <p className="text-sm text-[var(--color-ink-secondary)]">
                        No prior consultations on record for this patient.
                      </p>
                    ) : (
                      <ul className="space-y-2.5">
                        {caseDetail.patientHistory.map((past) => (
                          <li
                            key={past.id}
                            className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm"
                          >
                            <div className="flex flex-wrap justify-between gap-2 text-xs text-[var(--color-ink-secondary)]">
                              <span>{new Date(past.clientCreatedAt).toLocaleString()}</span>
                              <span className="font-semibold uppercase">{past.status}</span>
                            </div>
                            <p className="mt-1 font-semibold text-[var(--color-ink-primary)]">
                              {past.chiefComplaintSummary}
                            </p>
                            {past.doctorNote ? (
                              <p className="mt-1 text-xs text-[var(--color-ink-secondary)]">
                                Prior doctor note: {past.doctorNote.assessmentNotes}
                              </p>
                            ) : null}
                            {past.observations.length > 0 ? (
                              <div className="mt-2">
                                <ObservationList observations={past.observations} />
                              </div>
                            ) : null}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </Card>

              <SimulatedSessionPanel
                detail={caseDetail}
                busy={actionBusy}
                onSelectMode={handleSelectMode}
                onUpdateSessionStatus={handleSessionStatus}
                onSendMessage={handleSendMessage}
              />

              <DoctorAiDraftPanel
                detail={caseDetail}
                busy={actionBusy}
                onGenerateDraft={handleGenerateAiDraft}
                onApproveDraft={handleApproveAiDraft}
                onRejectDraft={handleRejectAiDraft}
              />

              <DoctorNotesAndPrescription
                key={caseDetail.consultation.id}
                detail={caseDetail}
                busy={actionBusy}
                onSaveNote={handleSaveNote}
                onSavePrescription={handleSavePrescription}
              />

              <DoctorReferralAndFollowUpPanel
                detail={caseDetail}
                busy={actionBusy}
                onCreateReferral={handleCreateReferral}
                onTransitionReferral={handleTransitionReferral}
                onScheduleFollowUp={handleScheduleFollowUp}
                onCompleteFollowUp={handleCompleteFollowUp}
              />
            </>
          )}
        </div>
      </div>
    </div>
  )
}
