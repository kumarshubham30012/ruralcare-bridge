import type { ReactNode } from 'react'

export interface CardProps {
  title?: string
  subtitle?: string
  headerAction?: ReactNode
  className?: string
  children: ReactNode
}

export function Card({ title, subtitle, headerAction, className = '', children }: CardProps) {
  return (
    <section
      className={`rounded-xl border border-[var(--color-border-strong)] bg-[var(--color-surface-card)] p-5 shadow-xs ${className}`}
    >
      {(title || subtitle || headerAction) && (
        <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div>
            {title && (
              <h2 className="text-lg font-bold text-[var(--color-ink-primary)]">{title}</h2>
            )}
            {subtitle && (
              <p className="mt-1 text-sm text-[var(--color-ink-secondary)]">{subtitle}</p>
            )}
          </div>
          {headerAction ? <div>{headerAction}</div> : null}
        </header>
      )}
      {children}
    </section>
  )
}
