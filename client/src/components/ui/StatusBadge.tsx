import { AlertCircle, CheckCircle2, Clock } from 'lucide-react'
import { useTranslation } from 'react-i18next'

export type SyncRecordStatus = 'pending' | 'synced' | 'needs_review'

export interface StatusBadgeProps {
  status: SyncRecordStatus
  className?: string
}

export function StatusBadge({ status, className = '' }: StatusBadgeProps) {
  const { t } = useTranslation()

  if (status === 'synced') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full bg-[var(--color-status-synced-bg)] px-3 py-1 text-xs font-bold text-[var(--color-status-synced-ink)] ${className}`}
      >
        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{t('status.synced')}</span>
      </span>
    )
  }

  if (status === 'needs_review') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full bg-[var(--color-status-review-bg)] px-3 py-1 text-xs font-bold text-[var(--color-status-review-ink)] ${className}`}
      >
        <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>{t('status.needsReview')}</span>
      </span>
    )
  }

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full bg-[var(--color-status-pending-bg)] px-3 py-1 text-xs font-bold text-[var(--color-status-pending-ink)] ${className}`}
    >
      <Clock className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{t('status.pending')}</span>
    </span>
  )
}
