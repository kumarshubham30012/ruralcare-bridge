import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Spinner } from './Spinner'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost'
  loading?: boolean
  children: ReactNode
}

const VARIANT_CLASSES: Record<NonNullable<ButtonProps['variant']>, string> = {
  primary:
    'bg-[var(--color-brand-700)] text-white hover:bg-[var(--color-brand-800)] border border-transparent',
  secondary:
    'bg-white text-[var(--color-ink-primary)] border border-[var(--color-border-strong)] hover:bg-[var(--color-surface-muted)]',
  danger: 'bg-[var(--color-emergency-bg)] text-white hover:bg-red-900 border border-transparent',
  ghost:
    'bg-transparent text-[var(--color-brand-700)] hover:bg-[var(--color-brand-50)] border border-transparent',
}

export function Button({
  variant = 'primary',
  loading = false,
  disabled,
  type = 'button',
  className = '',
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex min-h-12 min-w-12 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-base font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${VARIANT_CLASSES[variant]} ${className}`}
      {...rest}
    >
      {loading ? <Spinner size="sm" label="" /> : null}
      <span>{children}</span>
    </button>
  )
}
