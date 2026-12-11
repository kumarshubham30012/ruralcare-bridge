import { AlertTriangle, FlaskConical, Video, WifiOff } from 'lucide-react'
import type { ReactNode } from 'react'

export type BannerVariant = 'offline' | 'simulated' | 'demo' | 'emergency'

export interface BannerProps {
  variant: BannerVariant
  title: string
  children: ReactNode
  className?: string
}

const BANNER_STYLES: Record<BannerVariant, string> = {
  offline: 'border-amber-400 bg-amber-50 text-amber-950',
  simulated: 'border-indigo-400 bg-indigo-50 text-indigo-950',
  demo: 'border-teal-500 bg-[var(--color-brand-50)] text-slate-900',
  emergency:
    'border-red-950 bg-[var(--color-emergency-bg)] text-[var(--color-emergency-ink)]',
}

function BannerIcon({ variant }: { variant: BannerVariant }) {
  switch (variant) {
    case 'offline':
      return <WifiOff className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
    case 'simulated':
      return <Video className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
    case 'demo':
      return <FlaskConical className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
    case 'emergency':
      return <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
  }
}

export function Banner({ variant, title, children, className = '' }: BannerProps) {
  const role = variant === 'emergency' ? 'alert' : 'status'

  return (
    <div
      role={role}
      className={`flex items-start gap-3 rounded-xl border-2 px-4 py-3 text-sm ${BANNER_STYLES[variant]} ${className}`}
    >
      <BannerIcon variant={variant} />
      <div>
        <p className="font-bold">{title}</p>
        <div className="mt-0.5 leading-relaxed">{children}</div>
      </div>
    </div>
  )
}
