import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  createConsent,
  createConsultation,
  createObservation,
  createPatient,
  getClientDeviceId,
  getPatientDetail,
  listConsultations,
  newClientUuid,
  searchPatients,
  type ConsentRecordDto,
  type ConsultationRecord,
  type ObservationRecord,
  type ObservationType,
  type PatientRecord,
  type PatientSex,
  type SimulatedAttachmentMeta,
} from '../api/phase4Api'
import {
  completeFollowUp,
  getWorkerOperations,
  listFollowUps,
  listReferrals,
  transitionReferral,
  type FollowUpRecord,
  type ReferralRecord,
  type ReferralStatus,
  type WorkerOperationsResponse,
} from '../api/phase6Api'
import { ObservationList } from '../components/ObservationList'
import { ReferralStatusCard } from '../components/ReferralStatusCard'
import {
  Banner,
  Button,
  Card,
  EmptyState,
  ErrorState,
  FormField,
  Spinner,
  StatusBadge,
} from '../components/ui'

const SYMPTOM_CARDS = [
  'Fever',
  'Cough',
  'Headache',
  'Shortness of breath',
  'Dizziness',
  'Stomach pain',
  'Fatigue',
  'Skin rash',
] as const

export function WorkerPage() {
  const { t, i18n } = useTranslation()
  const [searchQuery, setSearchQuery] = useState('')
  const [patients, setPatients] = useState<PatientRecord[]>([])
  const [selectedPatient, setSelectedPatient] = useState<PatientRecord | null>(null)
  const [latestConsent, setLatestConsent] = useState<ConsentRecordDto | null>(null)
  const [consultations, setConsultations] = useState<ConsultationRecord[]>([])
  const [operations, setOperations] = useState<WorkerOperationsResponse | null>(null)
  const [referrals, setReferrals] = useState<ReferralRecord[]>([])
  const [followUps, setFollowUps] = useState<FollowUpRecord[]>([])
  const [showRegisterForm, setShowRegisterForm] = useState(false)
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([])
  const [emergencyFlag, setEmergencyFlag] = useState(false)
  const [attachments, setAttachments] = useState<SimulatedAttachmentMeta[]>([])
  const [draftConsultId, setDraftConsultId] = useState(() => newClientUuid())
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [statusMessage, setStatusMessage] = useState<string | null>(null)

  const loadPatientsAndQueue = useCallback(async (query = '') => {
    setLoading(true)
    setError(null)
    try {
      const [foundPatients, allConsults] = await Promise.all([
        searchPatients(query),
        listConsultations(),
      ])
      setPatients(foundPatients)
      setConsultations(allConsults)
      const [opsData, referralList, followUpList] = await Promise.all([
        getWorkerOperations().catch(() => null),
        listReferrals().catch(() => []),
        listFollowUps().catch(() => []),
      ])
      setOperations(opsData)
      setReferrals(referralList)
      setFollowUps(followUpList)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load facility records')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    Promise.all([searchPatients(''), listConsultations()])
      .then(async ([foundPatients, allConsults]) => {
        if (cancelled) return
        setPatients(foundPatients)
        setConsultations(allConsults)
        const [opsData, referralList, followUpList] = await Promise.all([
          getWorkerOperations().catch(() => null),
          listReferrals().catch(() => []),
          listFollowUps().catch(() => []),
        ])
        if (cancelled) return
        setOperations(opsData)
        setReferrals(referralList)
        setFollowUps(followUpList)
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load facility records')
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })

    return () => {
      cancelled = true
    }
  }, [])

  const selectPatient = async (patientId: string) => {
    setError(null)
    try {
      const detail = await getPatientDetail(patientId)
      setSelectedPatient(detail.patient)
      setLatestConsent(detail.latestConsent)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load patient details')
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
    setSubmitting(true)
    setError(null)
    setStatusMessage(null)
    try {
      await transitionReferral(referralId, payload)
      setStatusMessage(`Referral updated to ${payload.toStatus.replace(/_/g, ' ')}.`)
      await loadPatientsAndQueue(searchQuery)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update referral')
    } finally {
      setSubmitting(false)
    }
  }

  const handleCompleteFollowUp = async (followUpId: string) => {
    setSubmitting(true)
    setError(null)
    setStatusMessage(null)
    try {
      await completeFollowUp(followUpId)
      setStatusMessage('Follow-up marked completed.')
      await loadPatientsAndQueue(searchQuery)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to complete follow-up')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    void loadPatientsAndQueue(searchQuery)
  }

  const handleRegisterPatient = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    setSubmitting(true)
    setError(null)
    setStatusMessage(null)

    try {
      const created = await createPatient({
        id: newClientUuid(),
        fullName: String(formData.get('fullName') ?? '').trim(),
        ageYears: Number(formData.get('ageYears')),
        sex: String(formData.get('sex') ?? 'female') as PatientSex,
        villageLocality: String(formData.get('villageLocality') ?? '').trim(),
        phoneNumber: String(formData.get('phoneNumber') ?? '').trim() || undefined,
        preferredLanguage: String(formData.get('preferredLanguage') ?? 'en') as 'en' | 'hi',
        deviceId: getClientDeviceId(),
        clientCreatedAt: new Date().toISOString(),
      })
      form.reset()
      setShowRegisterForm(false)
      setSelectedPatient(created)
      setLatestConsent(null)
      setStatusMessage(`Registered fictional patient ${created.fullName} (${created.patientCode}).`)
      await loadPatientsAndQueue(searchQuery)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to register patient')
    } finally {
      setSubmitting(false)
    }
  }

  const handleConsent = async (consentGiven: boolean) => {
    if (!selectedPatient) return
    setSubmitting(true)
    setError(null)
    try {
      const consent = await createConsent({
        id: newClientUuid(),
        patientId: selectedPatient.id,
        consentVersion: 'v1.0-prototype',
        consentGiven,
        noticeLanguage: i18n.language.startsWith('hi') ? 'hi' : 'en',
        deviceId: getClientDeviceId(),
        clientCreatedAt: new Date().toISOString(),
      })
      setLatestConsent(consent)
      setStatusMessage(
        consentGiven
          ? `Consent recorded for ${selectedPatient.fullName}.`
          : `Consent withdrawn for ${selectedPatient.fullName}.`,
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save consent')
    } finally {
      setSubmitting(false)
    }
  }

  const toggleSymptom = (tag: string) => {
    setSelectedSymptoms((prev) =>
      prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag],
    )
  }

  const handleAddSimulatedAttachment = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const formData = new FormData(form)
    const filename = String(formData.get('filename') ?? '').trim()
    const type = String(formData.get('fileType') ?? 'application/pdf').trim()
    const size = Number(formData.get('fileSize') ?? 1024)
    if (!filename) return

    setAttachments((prev) => [
      ...prev.slice(0, 4),
      { filename, type, size: Number.isFinite(size) ? size : 1024, simulated: true },
    ])
    form.reset()
  }

  const handleSubmitConsultation = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!selectedPatient || !latestConsent || !latestConsent.consentGiven) {
      setError('A valid active consent record for this patient is required before submitting.')
      return
    }

    const form = event.currentTarget
    const formData = new FormData(form)
    const chiefComplaintSummary = String(formData.get('chiefComplaintSummary') ?? '').trim()
    const systolic = formData.get('bpSystolic') ? Number(formData.get('bpSystolic')) : null
    const diastolic = formData.get('bpDiastolic') ? Number(formData.get('bpDiastolic')) : null
    const pulse = formData.get('pulseBpm') ? Number(formData.get('pulseBpm')) : null
    const temp = formData.get('tempC') ? Number(formData.get('tempC')) : null
    const spo2 = formData.get('spo2Pct') ? Number(formData.get('spo2Pct')) : null
    const durationDays = formData.get('durationDays')
      ? Number(formData.get('durationDays'))
      : undefined
    const symptomNotes = String(formData.get('symptomNotes') ?? '').trim() || undefined

    const initialObservations: Array<{
      id: string
      observationType: ObservationType
      value: Record<string, unknown>
    }> = []

    if (selectedSymptoms.length > 0 || symptomNotes) {
      initialObservations.push({
        id: newClientUuid(),
        observationType: 'symptoms',
        value: {
          tags: selectedSymptoms,
          ...(durationDays !== undefined ? { durationDays } : {}),
          ...(symptomNotes ? { notes: symptomNotes } : {}),
        },
      })
    }
    if (systolic !== null && diastolic !== null) {
      initialObservations.push({
        id: newClientUuid(),
        observationType: 'blood_pressure',
        value: { systolic, diastolic, unit: 'mmHg' },
      })
    }
    if (pulse !== null) {
      initialObservations.push({
        id: newClientUuid(),
        observationType: 'heart_rate_bpm',
        value: { bpm: pulse, unit: 'bpm' },
      })
    }
    if (temp !== null) {
      initialObservations.push({
        id: newClientUuid(),
        observationType: 'temperature_c',
        value: { celsius: temp, unit: 'C' },
      })
    }
    if (spo2 !== null) {
      initialObservations.push({
        id: newClientUuid(),
        observationType: 'spo2_pct',
        value: { percent: spo2, unit: '%' },
      })
    }

    setSubmitting(true)
    setError(null)
    setStatusMessage(null)
    try {
      const result = await createConsultation({
        id: draftConsultId,
        patientId: selectedPatient.id,
        consentId: latestConsent.id,
        chiefComplaintSummary,
        emergencyFlag,
        simulatedAttachments: attachments,
        initialObservations,
        deviceId: getClientDeviceId(),
        clientCreatedAt: new Date().toISOString(),
      })

      form.reset()
      setSelectedSymptoms([])
      setAttachments([])
      setEmergencyFlag(false)
      setDraftConsultId(newClientUuid())
      setStatusMessage(
        result.consultation.emergencyWarningShown
          ? 'Emergency-flagged record saved. Arrange immediate in-person care.'
          : 'Consultation request and append-only observations saved.',
      )
      await loadPatientsAndQueue(searchQuery)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit consultation request')
    } finally {
      setSubmitting(false)
    }
  }

  const handleCorrectObservation = async (
    prior: ObservationRecord,
    correctedValue: Record<string, unknown>,
  ) => {
    await createObservation({
      id: newClientUuid(),
      patientId: prior.patientId,
      consultationRequestId: prior.consultationRequestId,
      observationType: prior.observationType,
      value: correctedValue,
      supersedesObservationId: prior.id,
      deviceId: getClientDeviceId(),
      clientCreatedAt: new Date().toISOString(),
    })
    await loadPatientsAndQueue(searchQuery)
  }

  const emergencyConsultations = consultations.filter((c) => c.emergencyWarningShown)
  const regularConsultations = consultations.filter((c) => !c.emergencyWarningShown)

  return (
    <div className="space-y-5">
      <Card
        title={t('worker.title')}
        subtitle={t('worker.subtitle')}
        headerAction={
          <Button variant="secondary" onClick={() => setShowRegisterForm((prev) => !prev)}>
            {t('worker.registerToggle')}
          </Button>
        }
      >
        <form onSubmit={handleSearch} className="flex flex-wrap items-end gap-3">
          <div className="min-w-60 flex-1">
            <FormField
              id="worker-patient-search"
              label={t('worker.searchLabel')}
              placeholder={t('worker.searchPlaceholder')}
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
            />
          </div>
          <Button type="submit">Search</Button>
        </form>

        {loading ? (
          <div className="mt-4">
            <Spinner label={t('common.loading')} />
          </div>
        ) : (
          <ul className="mt-4 grid gap-2 sm:grid-cols-2">
            {patients.map((patient) => (
              <li key={patient.id}>
                <button
                  type="button"
                  onClick={() => void selectPatient(patient.id)}
                  className={`min-h-12 w-full rounded-lg border p-3 text-left text-sm transition-colors ${
                    selectedPatient?.id === patient.id
                      ? 'border-[var(--color-brand-700)] bg-[var(--color-brand-50)]'
                      : 'border-[var(--color-border-strong)] bg-white hover:bg-[var(--color-surface-muted)]'
                  }`}
                >
                  <p className="font-bold text-[var(--color-ink-primary)]">
                    {patient.fullName} ({patient.patientCode})
                  </p>
                  <p className="text-xs text-[var(--color-ink-secondary)]">
                    {patient.ageYears}y · {patient.sex} · {patient.villageLocality}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      {error ? <ErrorState message={error} /> : null}
      {statusMessage ? (
        <div
          role="status"
          className="rounded-xl border border-teal-500 bg-[var(--color-brand-50)] px-4 py-3 text-sm font-semibold text-slate-900"
        >
          {statusMessage}
        </div>
      ) : null}

      {showRegisterForm ? (
        <Card title={t('worker.registerToggle')}>
          <form onSubmit={(event) => void handleRegisterPatient(event)} className="space-y-4">
            <FormField
              id="worker-reg-fullname"
              name="fullName"
              required
              label="Full name (fictional)"
              placeholder="e.g. Baljit Demo Patient"
            />
            <div className="grid gap-4 sm:grid-cols-3">
              <FormField
                id="worker-reg-age"
                name="ageYears"
                type="number"
                min={0}
                max={120}
                required
                label="Age (years)"
              />
              <FormField id="worker-reg-sex" label="Sex">
                <select
                  id="worker-reg-sex"
                  name="sex"
                  defaultValue="female"
                  className="min-h-12 w-full rounded-lg border border-[var(--color-border-strong)] bg-white px-3.5 py-2.5 text-base"
                >
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </select>
              </FormField>
              <FormField id="worker-reg-lang" label="Preferred language">
                <select
                  id="worker-reg-lang"
                  name="preferredLanguage"
                  defaultValue="en"
                  className="min-h-12 w-full rounded-lg border border-[var(--color-border-strong)] bg-white px-3.5 py-2.5 text-base"
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi</option>
                </select>
              </FormField>
            </div>
            <FormField
              id="worker-reg-locality"
              name="villageLocality"
              required
              label="Village or ward (fictional)"
              placeholder="e.g. Demo Ward 5, Nabha Area"
            />
            <FormField
              id="worker-reg-phone"
              name="phoneNumber"
              label="Demo phone label (optional)"
              placeholder="e.g. 555-0142"
            />
            <Button type="submit" loading={submitting}>
              {t('worker.registerSubmit')}
            </Button>
          </form>
        </Card>
      ) : null}

      {selectedPatient ? (
        <>
          <Card
            title={`${t('worker.consentHeading')}: ${selectedPatient.fullName}`}
            subtitle={t('worker.consentNotice')}
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm font-semibold">
                Current status:{' '}
                {latestConsent?.consentGiven ? 'Consent given (valid)' : 'No active consent'}
              </p>
              <div className="flex flex-wrap gap-2">
                <Button disabled={submitting} onClick={() => void handleConsent(true)}>
                  {t('worker.grantConsent')}
                </Button>
                <Button
                  variant="secondary"
                  disabled={submitting}
                  onClick={() => void handleConsent(false)}
                >
                  {t('worker.withdrawConsent')}
                </Button>
              </div>
            </div>
          </Card>

          <Card
            title={t('worker.intakeHeading')}
            subtitle={`Client Request UUID: ${draftConsultId}`}
          >
            {!latestConsent?.consentGiven ? (
              <p className="mb-4 rounded-lg border border-amber-400 bg-amber-50 p-3 text-sm font-semibold text-amber-950">
                Record patient consent above before submitting a consultation request.
              </p>
            ) : null}

            <form
              onSubmit={(event) => void handleSubmitConsultation(event)}
              className="space-y-4"
            >
              <FormField
                id="intake-complaint"
                name="chiefComplaintSummary"
                required
                label="Chief complaint summary"
                placeholder="e.g. Fever and dry cough for 2 days"
              />

              <div>
                <p className="mb-2 text-sm font-semibold text-[var(--color-ink-primary)]">
                  Structured symptom cards
                </p>
                <div className="flex flex-wrap gap-2">
                  {SYMPTOM_CARDS.map((tag) => {
                    const active = selectedSymptoms.includes(tag)
                    return (
                      <Button
                        key={tag}
                        variant={active ? 'primary' : 'secondary'}
                        aria-pressed={active}
                        onClick={() => toggleSymptom(tag)}
                      >
                        {tag}
                      </Button>
                    )
                  })}
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField
                  id="intake-duration"
                  name="durationDays"
                  type="number"
                  min={0}
                  max={3650}
                  label="Symptom duration (days)"
                />
                <FormField
                  id="intake-notes"
                  name="symptomNotes"
                  label="Additional history notes (optional)"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <FormField
                  id="intake-bp-sys"
                  name="bpSystolic"
                  type="number"
                  min={20}
                  max={350}
                  label="BP systolic (mmHg)"
                />
                <FormField
                  id="intake-bp-dia"
                  name="bpDiastolic"
                  type="number"
                  min={10}
                  max={250}
                  label="BP diastolic (mmHg)"
                />
                <FormField
                  id="intake-pulse"
                  name="pulseBpm"
                  type="number"
                  min={20}
                  max={300}
                  label="Pulse (bpm)"
                />
                <FormField
                  id="intake-temp"
                  name="tempC"
                  type="number"
                  step="0.1"
                  min={25}
                  max={46}
                  label="Temperature (°C)"
                />
                <FormField
                  id="intake-spo2"
                  name="spo2Pct"
                  type="number"
                  min={30}
                  max={100}
                  label="SpO2 (%)"
                />
              </div>

              <div className="rounded-lg border border-slate-300 bg-slate-50 p-3.5">
                <label className="flex min-h-12 cursor-pointer items-center gap-3 text-sm font-semibold text-slate-900">
                  <input
                    type="checkbox"
                    checked={emergencyFlag}
                    onChange={(event) => setEmergencyFlag(event.target.checked)}
                    className="h-5 w-5"
                  />
                  <span>{t('worker.emergencyCheckbox')}</span>
                </label>

                {emergencyFlag ? (
                  <Banner variant="emergency" title="Urgent in-person care required" className="mt-3">
                    {t('worker.emergencyWorkerAlert')}
                  </Banner>
                ) : null}
              </div>

              <Button
                type="submit"
                loading={submitting}
                disabled={!latestConsent?.consentGiven}
                variant={emergencyFlag ? 'danger' : 'primary'}
              >
                {t('worker.submitConsult')}
              </Button>
            </form>

            <div className="mt-5 border-t border-[var(--color-border-strong)] pt-4">
              <p className="text-sm font-semibold text-[var(--color-ink-primary)]">
                {t('worker.attachmentHeading')}
              </p>
              <form
                onSubmit={handleAddSimulatedAttachment}
                className="mt-2 flex flex-wrap items-end gap-2"
              >
                <FormField
                  id="sim-att-name"
                  name="filename"
                  label="Simulated filename"
                  placeholder="e.g. demo-cbc-report.pdf"
                />
                <FormField
                  id="sim-att-type"
                  name="fileType"
                  label="MIME type"
                  defaultValue="application/pdf"
                />
                <FormField
                  id="sim-att-size"
                  name="fileSize"
                  type="number"
                  label="Size (bytes)"
                  defaultValue="2048"
                />
                <Button type="submit" variant="secondary">
                  Add Simulated Metadata
                </Button>
              </form>
              {attachments.length > 0 ? (
                <ul className="mt-2 space-y-1 text-xs text-[var(--color-ink-secondary)]">
                  {attachments.map((att, idx) => (
                    <li key={`${att.filename}-${idx}`}>
                      [SIMULATED] {att.filename} ({att.type}, {att.size} bytes)
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </Card>
        </>
      ) : null}

      {emergencyConsultations.length > 0 ? (
        <Card title={t('worker.emergencyQueueHeading')}>
          <ul className="space-y-3">
            {emergencyConsultations.map((item) => (
              <li
                key={item.id}
                className="space-y-3 rounded-lg border-2 border-red-700 bg-red-50 p-4 text-red-950"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold">
                    {item.patient?.fullName} ({item.patient?.patientCode}) —{' '}
                    {item.chiefComplaintSummary}
                  </p>
                  <StatusBadge status="needs_review" />
                </div>
                <p className="text-sm font-semibold">{t('worker.emergencyWorkerAlert')}</p>
                {item.observations ? (
                  <ObservationList
                    observations={item.observations}
                    allowCorrection
                    onCorrectObservation={handleCorrectObservation}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card title={t('worker.asyncQueueHeading')}>
        {regularConsultations.length === 0 ? (
          <EmptyState title="No asynchronous consultation requests yet." />
        ) : (
          <ul className="space-y-4">
            {regularConsultations.map((item) => (
              <li
                key={item.id}
                className="space-y-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-[var(--color-ink-primary)]">
                    {item.patient?.fullName} ({item.patient?.patientCode}) —{' '}
                    {item.chiefComplaintSummary}
                  </p>
                  <StatusBadge status="synced" />
                </div>
                {item.simulatedAttachments.length > 0 ? (
                  <p className="text-xs text-[var(--color-ink-secondary)]">
                    Simulated attachments:{' '}
                    {item.simulatedAttachments.map((a) => a.filename).join(', ')}
                  </p>
                ) : null}
                {item.observations ? (
                  <ObservationList
                    observations={item.observations}
                    allowCorrection
                    onCorrectObservation={handleCorrectObservation}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card
        title="Worker Operations Overview"
        subtitle="Pending consultations, missed follow-ups (computed), and referrals awaiting feedback."
      >
        {!operations ? (
          <p className="text-sm text-[var(--color-ink-secondary)]">
            Operations summary will appear when facility records are loaded.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                <p className="text-xs font-semibold text-[var(--color-ink-secondary)]">
                  Pending Consultations
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[var(--color-ink-primary)]">
                  {operations.counts.pendingConsultations}
                </p>
              </div>
              <div className="rounded-lg border border-red-200 bg-red-50 p-3">
                <p className="text-xs font-semibold text-red-900">Missed Follow-Ups</p>
                <p className="mt-1 text-2xl font-extrabold text-red-900">
                  {operations.counts.missedFollowUps}
                </p>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                <p className="text-xs font-semibold text-amber-950">
                  Referrals Awaiting Feedback
                </p>
                <p className="mt-1 text-2xl font-extrabold text-amber-950">
                  {operations.counts.referralsAwaitingFeedback}
                </p>
              </div>
            </div>

            {operations.missedFollowUps.length > 0 ? (
              <div>
                <h3 className="mb-2 text-sm font-bold text-red-900">Missed Follow-Ups</h3>
                <ul className="space-y-2">
                  {operations.missedFollowUps.map((fu) => (
                    <li
                      key={fu.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-white p-3 text-sm"
                    >
                      <div>
                        <p className="font-bold">
                          {fu.patient?.fullName} ({fu.patient?.patientCode}) · {fu.scheduledDate}
                        </p>
                        <p className="text-xs text-[var(--color-ink-secondary)]">
                          {fu.plainLanguageStatus}
                        </p>
                      </div>
                      <Button
                        variant="secondary"
                        disabled={submitting}
                        onClick={() => void handleCompleteFollowUp(fu.id)}
                      >
                        Mark Completed
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {operations.referralsAwaitingFeedback.length > 0 ? (
              <div>
                <h3 className="mb-2 text-sm font-bold text-amber-950">
                  Referrals Awaiting Feedback
                </h3>
                <div className="space-y-2">
                  {operations.referralsAwaitingFeedback.map((ref) => (
                    <ReferralStatusCard
                      key={ref.id}
                      referral={ref}
                      busy={submitting}
                      onTransition={handleTransitionReferral}
                    />
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}
      </Card>

      <Card title="Facility Referrals & Follow-Ups (Plain Language)">
        <div className="space-y-4">
          <div>
            <h3 className="mb-2 text-sm font-bold text-[var(--color-ink-primary)]">
              Referrals ({referrals.length})
            </h3>
            {referrals.length === 0 ? (
              <p className="text-sm text-[var(--color-ink-secondary)]">No referrals yet.</p>
            ) : (
              <div className="space-y-3">
                {referrals.map((ref) => (
                  <ReferralStatusCard
                    key={ref.id}
                    referral={ref}
                    busy={submitting}
                    onTransition={handleTransitionReferral}
                  />
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="mb-2 text-sm font-bold text-[var(--color-ink-primary)]">
              Follow-Up Tasks ({followUps.length})
            </h3>
            {followUps.length === 0 ? (
              <p className="text-sm text-[var(--color-ink-secondary)]">
                No follow-ups scheduled yet.
              </p>
            ) : (
              <ul className="space-y-2.5">
                {followUps.map((fu) => (
                  <li
                    key={fu.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--color-border-strong)] bg-white p-3 text-sm"
                  >
                    <div>
                      <p className="font-bold">
                        {fu.patient?.fullName} ({fu.patient?.patientCode}) · {fu.scheduledDate} ·{' '}
                        <span className="uppercase">{fu.computedStatus}</span>
                      </p>
                      <p className="text-xs text-[var(--color-ink-secondary)]">
                        {fu.plainLanguageStatus} — {fu.instructions}
                      </p>
                    </div>
                    {fu.computedStatus !== 'completed' ? (
                      <Button
                        variant="secondary"
                        disabled={submitting}
                        onClick={() => void handleCompleteFollowUp(fu.id)}
                      >
                        Mark Completed
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </Card>
    </div>
  )
}
