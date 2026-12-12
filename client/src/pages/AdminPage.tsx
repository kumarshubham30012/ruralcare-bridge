import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  createAdminFacility,
  getAdminMonitoring,
  listAdminAuditLogs,
  listAdminFacilities,
  listAdminUsers,
  updateAdminUserStatus,
  verifyAdminDoctor,
  verifyAdminWorker,
  type AdminAuditLogRecord,
  type AdminFacilityRecord,
  type AdminMonitoringSummary,
  type AdminUserRecord,
} from '../api/adminApi'
import { useAuth } from '../auth/authContextState'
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

export function AdminPage() {
  const { t } = useTranslation()
  const { user: currentUser } = useAuth()

  const [users, setUsers] = useState<AdminUserRecord[]>([])
  const [facilities, setFacilities] = useState<AdminFacilityRecord[]>([])
  const [monitoring, setMonitoring] = useState<AdminMonitoringSummary | null>(null)
  const [auditLogs, setAuditLogs] = useState<AdminAuditLogRecord[]>([])
  const [disclaimer, setDisclaimer] = useState('Demo verification, not an official credential check')

  const [workerFacilityChoices, setWorkerFacilityChoices] = useState<Record<string, string>>({})
  const [facilityName, setFacilityName] = useState('')
  const [facilityType, setFacilityType] = useState('Sub-Centre (Demo)')
  const [facilityLocality, setFacilityLocality] = useState('')

  const [auditActorFilter, setAuditActorFilter] = useState('')
  const [auditActionFilter, setAuditActionFilter] = useState('')
  const [auditFromFilter, setAuditFromFilter] = useState('')
  const [auditToFilter, setAuditToFilter] = useState('')

  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)

  const refreshAdminWorkspace = useCallback(
    async (auditFilters?: {
      actorUserId?: string
      action?: string
      from?: string
      to?: string
    }) => {
      setError(null)
      try {
        const [usersData, facilityList, monitoringData, logs] = await Promise.all([
          listAdminUsers(),
          listAdminFacilities(),
          getAdminMonitoring(),
          listAdminAuditLogs(auditFilters),
        ])
        setUsers(usersData.users)
        setDisclaimer(usersData.disclaimer)
        setFacilities(facilityList)
        setMonitoring(monitoringData)
        setAuditLogs(logs)
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load admin workspace')
      } finally {
        setLoading(false)
      }
    },
    [],
  )

  useEffect(() => {
    let active = true
    Promise.all([
      listAdminUsers(),
      listAdminFacilities(),
      getAdminMonitoring(),
      listAdminAuditLogs(),
    ])
      .then(([usersData, facilityList, monitoringData, logs]) => {
        if (!active) return
        setUsers(usersData.users)
        setDisclaimer(usersData.disclaimer)
        setFacilities(facilityList)
        setMonitoring(monitoringData)
        setAuditLogs(logs)
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : 'Unable to load admin workspace')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const handleDoctorDecision = async (userId: string, decision: 'verified' | 'rejected') => {
    setBusy(true)
    setError(null)
    setFeedback(null)
    try {
      await verifyAdminDoctor(userId, decision)
      await refreshAdminWorkspace()
      setFeedback(`Doctor ${decision} (${disclaimer}).`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update doctor verification')
    } finally {
      setBusy(false)
    }
  }

  const handleWorkerDecision = async (userId: string, decision: 'approved' | 'rejected') => {
    setBusy(true)
    setError(null)
    setFeedback(null)
    try {
      const selectedFacility = workerFacilityChoices[userId] || facilities[0]?.id
      await verifyAdminWorker(
        userId,
        decision,
        decision === 'approved' ? selectedFacility : undefined,
      )
      await refreshAdminWorkspace()
      setFeedback(`Health worker ${decision}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update worker approval')
    } finally {
      setBusy(false)
    }
  }

  const handleToggleAccountActive = async (userId: string, nextActive: boolean) => {
    setBusy(true)
    setError(null)
    setFeedback(null)
    try {
      await updateAdminUserStatus(userId, nextActive)
      await refreshAdminWorkspace()
      setFeedback(nextActive ? 'Account reactivated.' : 'Account suspended.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update account status')
    } finally {
      setBusy(false)
    }
  }

  const handleCreateFacility = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    setFeedback(null)
    try {
      const created = await createAdminFacility({
        name: facilityName.trim(),
        facilityType: facilityType.trim(),
        locality: facilityLocality.trim(),
      })
      setFacilityName('')
      setFacilityLocality('')
      await refreshAdminWorkspace()
      setFeedback(`Registered fictional facility: ${created.name}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create facility')
    } finally {
      setBusy(false)
    }
  }

  const handleAuditFilterSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const logs = await listAdminAuditLogs({
        actorUserId: auditActorFilter,
        action: auditActionFilter,
        from: auditFromFilter,
        to: auditToFilter,
      })
      setAuditLogs(logs)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to filter audit logs')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-5">
      <Banner variant="demo" title={t('banners.demoTitle')}>
        {t('banners.demoBody')} · <strong>{disclaimer}</strong>
      </Banner>

      <Card title={t('admin.title')} subtitle={t('admin.subtitle')}>
        <p className="text-sm font-medium text-amber-900">
          {disclaimer} — Admins manage approvals, accounts, facilities, monitoring counts, and
          non-medical audit logs only. Admins cannot create or edit clinical notes, prescriptions,
          observations, or referral decisions.
        </p>
      </Card>

      {error ? (
        <ErrorState
          title="Admin action failed"
          message={error}
          onRetry={() => void refreshAdminWorkspace()}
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

      {loading ? (
        <Spinner label="Loading admin console..." />
      ) : (
        <>
          <Card
            title="Operations Monitoring (Counts Only)"
            subtitle="Aggregated counts across consultations, referrals by status, and follow-ups (missed computed on list)."
          >
            {monitoring ? (
              <div className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-3">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <p className="text-xs font-semibold text-[var(--color-ink-secondary)]">
                      Pending Consultations
                    </p>
                    <p className="mt-1 text-2xl font-extrabold">{monitoring.consultations.pending}</p>
                    <p className="text-xs text-[var(--color-ink-secondary)]">
                      Awaiting: {monitoring.consultations.awaitingDoctorReview} · Active:{' '}
                      {monitoring.consultations.inConsultation}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <p className="text-xs font-semibold text-[var(--color-ink-secondary)]">
                      Follow-Ups (Upcoming / Missed / Done)
                    </p>
                    <p className="mt-1 text-2xl font-extrabold">{monitoring.followUps.total}</p>
                    <p className="text-xs text-[var(--color-ink-secondary)]">
                      Upcoming: {monitoring.followUps.scheduledUpcoming} · Missed (computed):{' '}
                      {monitoring.followUps.missedComputed} · Completed:{' '}
                      {monitoring.followUps.completed}
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <p className="text-xs font-semibold text-[var(--color-ink-secondary)]">
                      Total Consultations
                    </p>
                    <p className="mt-1 text-2xl font-extrabold">{monitoring.consultations.total}</p>
                    <p className="text-xs text-[var(--color-ink-secondary)]">
                      Completed: {monitoring.consultations.completed} · Referred:{' '}
                      {monitoring.consultations.referred}
                    </p>
                  </div>
                </div>

                <div>
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-[var(--color-ink-secondary)]">
                    Referrals by Status
                  </p>
                  <div className="grid gap-2 sm:grid-cols-4">
                    {Object.entries(monitoring.referralsByStatus).map(([status, count]) => (
                      <div
                        key={status}
                        className="flex items-center justify-between rounded border border-slate-200 bg-white px-3 py-2 text-xs"
                      >
                        <span className="font-semibold">{status.replace(/_/g, ' ')}</span>
                        <span className="font-bold">{count}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : null}
          </Card>

          <Card
            title="Users, Demo Approvals & Account Status"
            subtitle="Demo verification, not an official credential check."
          >
            {users.length === 0 ? (
              <EmptyState title="No users found" />
            ) : (
              <ul className="space-y-3">
                {users.map((u) => {
                  const isSelf = currentUser?.id === u.id
                  const badgeStatus =
                    u.approvalStatus === 'approved' && u.isActive
                      ? 'synced'
                      : u.approvalStatus === 'rejected' || !u.isActive
                        ? 'needs_review'
                        : 'pending'

                  return (
                    <li
                      key={u.id}
                      className="space-y-2 rounded-xl border border-[var(--color-border-strong)] bg-white p-4 text-sm"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="font-bold text-[var(--color-ink-primary)]">
                            {u.displayName} ({u.username}) ·{' '}
                            <span className="uppercase">{u.role}</span>
                          </p>
                          <p className="text-xs text-[var(--color-ink-secondary)]">
                            ID: {u.id} · Approval: {u.approvalStatus} · Account:{' '}
                            {u.isActive ? 'Active' : 'Suspended'}
                            {u.facility ? ` · Facility: ${u.facility.name}` : ''}
                          </p>
                          {u.doctorProfile ? (
                            <p className="mt-1 text-xs text-amber-900">
                              Demo Verification ({u.doctorProfile.verificationStatus}):{' '}
                              {u.doctorProfile.qualification} · {u.doctorProfile.registrationNumber}{' '}
                              ({u.doctorProfile.registrationCouncil})
                            </p>
                          ) : null}
                        </div>
                        <StatusBadge status={badgeStatus} />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {u.role === 'doctor' ? (
                          <>
                            <Button
                              variant="primary"
                              disabled={busy}
                              onClick={() => void handleDoctorDecision(u.id, 'verified')}
                            >
                              Approve Doctor (Demo)
                            </Button>
                            <Button
                              variant="secondary"
                              disabled={busy}
                              onClick={() => void handleDoctorDecision(u.id, 'rejected')}
                            >
                              Reject Doctor
                            </Button>
                          </>
                        ) : null}

                        {u.role === 'health_worker' ? (
                          <>
                            <label htmlFor={`fac-select-${u.id}`} className="sr-only">
                              Assign facility for {u.username}
                            </label>
                            <select
                              id={`fac-select-${u.id}`}
                              value={
                                workerFacilityChoices[u.id] ?? u.facilityId ?? facilities[0]?.id ?? ''
                              }
                              onChange={(e) =>
                                setWorkerFacilityChoices((prev) => ({
                                  ...prev,
                                  [u.id]: e.target.value,
                                }))
                              }
                              disabled={busy}
                              className="min-h-10 rounded-lg border border-[var(--color-border-strong)] bg-white px-2.5 py-1.5 text-xs"
                            >
                              {facilities.map((f) => (
                                <option key={f.id} value={f.id}>
                                  {f.name}
                                </option>
                              ))}
                            </select>
                            <Button
                              variant="primary"
                              disabled={busy}
                              onClick={() => void handleWorkerDecision(u.id, 'approved')}
                            >
                              Approve Worker
                            </Button>
                            <Button
                              variant="secondary"
                              disabled={busy}
                              onClick={() => void handleWorkerDecision(u.id, 'rejected')}
                            >
                              Reject Worker
                            </Button>
                          </>
                        ) : null}

                        {!isSelf ? (
                          <Button
                            variant="secondary"
                            disabled={busy}
                            onClick={() => void handleToggleAccountActive(u.id, !u.isActive)}
                          >
                            {u.isActive ? 'Suspend Account' : 'Reactivate Account'}
                          </Button>
                        ) : null}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}
          </Card>

          <Card title="Facility Registration & Directory" subtitle="Fictional demo clinics only.">
            <form
              onSubmit={(e) => void handleCreateFacility(e)}
              className="mb-4 grid gap-3 sm:grid-cols-4 sm:items-end"
            >
              <FormField
                id="facility-name"
                label="Facility name (fictional)"
                required
                value={facilityName}
                onChange={(e) => setFacilityName(e.target.value)}
                placeholder="e.g. Demo Sub-Centre Beta"
              />
              <FormField
                id="facility-type"
                label="Facility type"
                required
                value={facilityType}
                onChange={(e) => setFacilityType(e.target.value)}
              />
              <FormField
                id="facility-locality"
                label="Locality"
                required
                value={facilityLocality}
                onChange={(e) => setFacilityLocality(e.target.value)}
                placeholder="e.g. Nabha Ward 5"
              />
              <Button type="submit" disabled={busy}>
                Register Facility
              </Button>
            </form>

            <ul className="space-y-2 text-sm">
              {facilities.map((f) => (
                <li
                  key={f.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                >
                  <div>
                    <span className="font-bold">{f.name}</span> · {f.facilityType} ({f.locality})
                  </div>
                  <span className="text-xs text-[var(--color-ink-secondary)]">
                    Users: {f.userCount} · Patients: {f.patientCount}
                  </span>
                </li>
              ))}
            </ul>
          </Card>

          <Card
            title={t('admin.auditHeading')}
            subtitle="IDs and actions only — no medical text or patient names."
          >
            <form
              onSubmit={(e) => void handleAuditFilterSubmit(e)}
              className="mb-4 grid gap-3 sm:grid-cols-5 sm:items-end"
            >
              <FormField
                id="audit-actor"
                label="Actor User UUID"
                value={auditActorFilter}
                onChange={(e) => setAuditActorFilter(e.target.value)}
                placeholder="Optional UUID"
              />
              <FormField
                id="audit-action"
                label="Action"
                value={auditActionFilter}
                onChange={(e) => setAuditActionFilter(e.target.value)}
                placeholder="e.g. FACILITY_CREATED"
              />
              <FormField
                id="audit-from"
                type="date"
                label="From date"
                value={auditFromFilter}
                onChange={(e) => setAuditFromFilter(e.target.value)}
              />
              <FormField
                id="audit-to"
                type="date"
                label="To date"
                value={auditToFilter}
                onChange={(e) => setAuditToFilter(e.target.value)}
              />
              <Button type="submit" variant="secondary" disabled={busy}>
                Filter Audit Logs
              </Button>
            </form>

            {auditLogs.length === 0 ? (
              <EmptyState title="No audit entries match filters" />
            ) : (
              <ul className="space-y-2 text-xs">
                {auditLogs.map((entry) => (
                  <li
                    key={entry.id}
                    className="rounded-lg border border-[var(--color-border-strong)] bg-white px-3.5 py-2.5 font-mono"
                  >
                    <span>{new Date(entry.createdAt).toLocaleString()}</span> ·{' '}
                    <strong>{entry.action}</strong> · actor={entry.actorUserId ?? 'system'} (
                    {entry.actorRole ?? 'n/a'}) · target={entry.targetType ?? 'n/a'}:
                    {entry.targetId ?? 'n/a'}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  )
}
