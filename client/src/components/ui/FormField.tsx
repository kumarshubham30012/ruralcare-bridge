import type { InputHTMLAttributes, ReactNode } from 'react'

export interface FormFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> {
  id: string
  label: string
  hint?: string
  error?: string
  children?: ReactNode
}

export function FormField({
  id,
  label,
  hint,
  error,
  children,
  className = '',
  ...inputProps
}: FormFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [hintId, errorId].filter(Boolean).join(' ') || undefined

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold text-[var(--color-ink-primary)]">
        {label}
      </label>
      {children ? (
        children
      ) : (
        <input
          id={id}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          className={`min-h-12 w-full rounded-lg border bg-white px-3.5 py-2.5 text-base text-[var(--color-ink-primary)] placeholder:text-slate-500 ${
            error ? 'border-red-700' : 'border-[var(--color-border-strong)]'
          } ${className}`}
          {...inputProps}
        />
      )}
      {hint && (
        <p id={hintId} className="text-xs text-[var(--color-ink-secondary)]">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-xs font-semibold text-red-800">
          {error}
        </p>
      )}
    </div>
  )
}
