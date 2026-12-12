import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  createConsent,
  createPatient,
  getClientDeviceId,
  getPatientDetail,
  listConsultations,
  newClientUuid,
  searchPatients,
  type ConsentRecordDto,
  type ConsultationRecord,
  type PatientRecord,
  type PatientSex,
} from '../api/phase4Api'
import {
  listFollowUps,
  listReferrals,
  transitionReferral,
  type FollowUpRecord,
  type ReferralRecord,
  type ReferralStatus,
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

function explainConsultationStatus(consult: ConsultationRecord): string {
  if (consult.emergencyWarningShown) {
    return 'Emergency flag recorded — seek immediate in-person care rather than waiting for an online reply.'
  }
  switch (consult.status) {
    case 'awaiting_doctor_review':
      return 'Submitted and waiting in the doctor review queue.'
    case 'in_consultation':
      return 'A doctor has opened your request.'
    case 'completed':
      return 'Consultation completed.'
    case 'referred':
      return 'Referred to another health facility.'
    case 'cancelled':
      return 'Consultation cancelled.'
  }
}

export function PatientPage() {
  const { t, i18n } = useTranslation()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [patient, setPatient] = useState<PatientRecord | null>(null)
  const [latestConsent, setLatestConsent] = useState<ConsentRecordDto | null>(null)
  const [consultations, setConsultations] = useState<ConsultationRecord[]>([])
  const [referrals, setReferrals] = useState<ReferralRecord[]>([])
  const [followUps, setFollowUps] = useState<FollowUpRecord[]>([])
  const [submitting, setSubmitting] = useState(false)

  const loadPatientWorkspace = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const myPatients = await searchPatients()
      if (myPatients.length === 0) {
        setPatient(null)
        setLatestConsent(null)
        setConsultations([])
        setReferrals([])
        setFollowUps([])
        return
      }

      const own = myPatients[0]
      const [detail, consultList, referralList, followUpList] = await Promise.all([
        getPatientDetail(own.id),
        listConsultations(own.id),
        listReferrals({ patientId: own.id }).catch(() => []),
        listFollowUps({ patientId: own.id }).catch(() => []),
      ])
      setPatient(detail.patient)
      setLatestConsent(detail.latestConsent)
      setConsultations(consultList)
      setReferrals(referralList)
      setFollowUps(followUpList)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load patient records')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let cancelled = false
    searchPatients()
      .then(async (myPatients) => {
        if (cancelled) return
        if (myPatients.length === 0) {
          setPatient(null)
          setLatestConsent(null)
          setConsultations([])
          setReferrals([])
          setFollowUps([])
          return
        }
        const own = myPatients[0]
        const [detail, consultList, referralList, followUpList] = await Promise.all([
          getPatientDetail(own.id),
          listConsultations(own.id),
          listReferrals({ patientId: own.id }).catch(() => []),
          listFollowUps({ patientId: own.id }).catch(() => []),
        ])
        if (cancelled) return
        setPatient(detail.patient)
        setLatestConsent(detail.latestConsent)
        setConsultations(consultList)
        setReferrals(referralList)
        setFollowUps(followUpList)
      })
      .catch((err) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Unable to load patient records')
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

  const handleSelfRegister = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const formData = new FormData(event.currentTarget)
    setSubmitting(true)
    setError(null)

    try {
      await createPatient({
        id: newClientUuid(),
        fullName: String(formData.get('fullName') ?? '').trim(),
        ageYears: Number(formData.get('ageYears')),
        sex: String(formData.get('sex') ?? 'prefer_not_to_say') as PatientSex,
        villageLocality: String(formData.get('villageLocality') ?? '').trim(),
        phoneNumber: String(formData.get('phoneNumber') ?? '').trim() || undefined,
        preferredLanguage: i18n.language.startsWith('hi') ? 'hi' : 'en',
        deviceId: getClientDeviceId(),
        clientCreatedAt: new Date().toISOString(),
      })
      await loadPatientWorkspace()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save patient profile')
    } finally {
      setSubmitting(false)
    }
  }

  const handleConsentToggle = async (consentGiven: boolean) => {
    if (!patient) return
    setSubmitting(true)
    setError(null)
    try {
      const recorded = await createConsent({
        id: newClientUuid(),
        patientId: patient.id,
        consentVersion: 'v1.0-prototype',
        consentGiven,
        noticeLanguage: i18n.language.startsWith('hi') ? 'hi' : 'en',
        deviceId: getClientDeviceId(),
        clientCreatedAt: new Date().toISOString(),
      })
      setLatestConsent(recorded)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update consent')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <Card>
        <Spinner label={t('common.loading')} />
      </Card>
    )
  }

  return (
    <div className="space-y-5">
      {error ? <ErrorState message={error} onRetry={() => void loadPatientWorkspace()} /> : null}

      {!patient ? (
        <Card title={t('patient.selfRegisterTitle')} subtitle={t('patient.selfRegisterSubtitle')}>
          <form onSubmit={(event) => void handleSelfRegister(event)} className="space-y-4">
            <FormField
              id="self-fullName"
              name="fullName"
              required
              label="Full name (fictional)"
              placeholder="e.g. Simran Demo Patient"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField
                id="self-age"
                name="ageYears"
                type="number"
                min={0}
                max={120}
                required
                label="Age (years)"
              />
              <FormField id="self-sex" label="Sex">
                <select
                  id="self-sex"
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
            </div>
            <FormField
              id="self-locality"
              name="villageLocality"
              required
              label="Village or ward (fictional)"
              placeholder="e.g. Demo Ward 4, Nabha Area"
            />
            <FormField
              id="self-phone"
              name="phoneNumber"
              label="Demo contact label (optional)"
              placeholder="e.g. 555-0199"
            />
            <Button type="submit" loading={submitting}>
              Save My Profile
            </Button>
          </form>
        </Card>
      ) : (
        <>
          <Card
            title={t('patient.profileHeading')}
            subtitle={`${patient.fullName} (${patient.patientCode}) · ${patient.villageLocality}`}
          >
            <div className="grid gap-2 text-sm text-[var(--color-ink-secondary)] sm:grid-cols-3">
              <p>
                <strong>Age:</strong> {patient.ageYears} years
              </p>
              <p>
                <strong>Sex:</strong> {patient.sex}
              </p>
              <p>
                <strong>Consent:</strong>{' '}
                {latestConsent?.consentGiven ? 'Given (v1.0)' : 'Not active / withdrawn'}
              </p>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button
                variant="secondary"
                disabled={submitting}
                onClick={() => void handleConsentToggle(true)}
              >
                Grant Consent
              </Button>
              <Button
                variant="ghost"
                disabled={submitting}
                onClick={() => void handleConsentToggle(false)}
              >
                Withdraw Consent
              </Button>
            </div>
          </Card>

          <Card title={t('patient.plainLanguageTitle')}>
            <p className="text-sm leading-relaxed text-[var(--color-ink-secondary)]">
              {t('patient.plainLanguageBody')}
            </p>
          </Card>

          <Card title={t('patient.consultationsHeading')}>
            {consultations.length === 0 ? (
              <EmptyState title={t('patient.noConsultations')} />
            ) : (
              <ul className="space-y-4">
                {consultations.map((item) => (
                  <li
                    key={item.id}
                    className="space-y-3 rounded-lg border border-[var(--color-border-strong)] bg-[var(--color-surface-canvas)] p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-[var(--color-ink-primary)]">
                        {new Date(item.clientCreatedAt).toLocaleDateString()} ·{' '}
                        {item.chiefComplaintSummary}
                      </p>
                      <StatusBadge
                        status={item.emergencyWarningShown ? 'needs_review' : 'synced'}
                      />
                    </div>
                    <p className="text-sm text-[var(--color-ink-secondary)]">
                      {explainConsultationStatus(item)}
                    </p>
                    {item.observations ? (
                      <ObservationList observations={item.observations} />
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}

      <Card title="Referrals & Follow-Up Status (Plain Language)">
        <Banner variant="demo" title={t('banners.demoTitle')} className="mb-4">
          {t('banners.demoBody')}
        </Banner>

        <div className="space-y-4">
          <div>
            <h3 className="mb-2 text-sm font-bold text-[var(--color-ink-primary)]">
              Referrals ({referrals.length})
            </h3>
            {referrals.length === 0 ? (
              <p className="text-sm text-[var(--color-ink-secondary)]">No referrals recorded.</p>
            ) : (
              <div className="space-y-3">
                {referrals.map((ref) => (
                  <ReferralStatusCard
                    key={ref.id}
                    referral={ref}
                    busy={submitting}
                    onTransition={async (referralId, payload: { toStatus: ReferralStatus }) => {
                      setSubmitting(true)
                      setError(null)
                      try {
                        await transitionReferral(referralId, payload)
                        await loadPatientWorkspace()
                      } catch (err) {
                        setError(
                          err instanceof Error ? err.message : 'Unable to update referral status',
                        )
                      } finally {
                        setSubmitting(false)
                      }
                    }}
                  />
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="mb-2 text-sm font-bold text-[var(--color-ink-primary)]">
              Follow-Ups ({followUps.length})
            </h3>
            {followUps.length === 0 ? (
              <p className="text-sm text-[var(--color-ink-secondary)]">{t('patient.noFollowUps')}</p>
            ) : (
              <ul className="space-y-2.5">
                {followUps.map((fu) => (
                  <li
                    key={fu.id}
                    className="rounded-lg border border-[var(--color-border-strong)] bg-white p-3 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-bold text-[var(--color-brand-800)]">{fu.scheduledDate}</p>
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
                    <p className="mt-1 text-sm text-[var(--color-ink-primary)]">
                      {fu.plainLanguageStatus}
                    </p>
                    <p className="mt-1 text-xs text-[var(--color-ink-secondary)]">
                      Instructions: {fu.instructions}
                    </p>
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
