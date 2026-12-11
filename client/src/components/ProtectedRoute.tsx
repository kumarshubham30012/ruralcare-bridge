import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, useLocation } from 'react-router-dom'
import type { UserRole } from '../api/authApi'
import { useAuth } from '../auth/authContextState'
import { Banner, Card, ErrorState, Spinner } from './ui'

export interface ProtectedRouteProps {
  allowedRoles: readonly UserRole[]
  requireApprovedDoctor?: boolean
  requireApprovedWorker?: boolean
  children: ReactNode
}

export function ProtectedRoute({
  allowedRoles,
  requireApprovedDoctor = false,
  requireApprovedWorker = false,
  children,
}: ProtectedRouteProps) {
  const { t } = useTranslation()
  const { user, loading } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <Card>
        <Spinner label={t('common.loading')} />
      </Card>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (!allowedRoles.includes(user.role)) {
    return <ErrorState title={t('auth.forbiddenTitle')} message={t('auth.forbiddenBody')} />
  }

  if (
    requireApprovedDoctor &&
    (user.approvalStatus !== 'approved' || user.doctorVerificationStatus !== 'verified')
  ) {
    return (
      <Card title={t('auth.pendingDoctorTitle')}>
        <Banner variant="demo" title={t('auth.demoVerificationHeading')}>
          {t('auth.pendingDoctorBody')}
        </Banner>
      </Card>
    )
  }

  if (requireApprovedWorker && user.approvalStatus !== 'approved') {
    return (
      <Card title={t('auth.pendingWorkerTitle')}>
        <p className="text-sm text-[var(--color-ink-secondary)]">{t('auth.pendingWorkerBody')}</p>
      </Card>
    )
  }

  return <>{children}</>
}
