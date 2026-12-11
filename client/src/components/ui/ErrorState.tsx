import { AlertOctagon } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { Button } from './Button'

export interface ErrorStateProps {
  title?: string
  message: string
  onRetry?: () => void
}

export function ErrorState({ title, message, onRetry }: ErrorStateProps) {
  const { t } = useTranslation()

  return (
    <div
      role="alert"
      className="flex flex-col items-start gap-3 rounded-xl border-2 border-red-300 bg-red-50 p-5 text-red-950"
    >
      <div className="flex items-center gap-2">
        <AlertOctagon className="h-5 w-5 shrink-0 text-red-800" aria-hidden="true" />
        <h3 className="text-base font-bold">{title ?? t('common.errorDefaultTitle')}</h3>
      </div>
      <p className="text-sm">{message}</p>
      {onRetry ? (
        <Button variant="secondary" onClick={onRetry}>
          {t('common.errorRetry')}
        </Button>
      ) : null}
    </div>
  )
}
