// Submit button with a built-in loading state and the shared button variants.
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Spinner } from './Spinner'

export type AuthButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

interface AuthButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: AuthButtonVariant
  loading?: boolean
  children: ReactNode
}

const VARIANT_CLASS: Record<AuthButtonVariant, string> = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  ghost: 'btn-ghost',
  danger: 'btn-danger',
}

export function AuthButton({
  variant = 'primary',
  loading = false,
  disabled,
  children,
  className,
  ...props
}: AuthButtonProps) {
  const classes = ['btn', VARIANT_CLASS[variant], 'btn-block', className ?? '']
    .filter((value) => value.length > 0)
    .join(' ')

  return (
    <button
      {...props}
      type={props.type ?? 'submit'}
      className={classes}
      disabled={disabled === true || loading}
      aria-busy={loading || undefined}
    >
      {loading && <Spinner className="h-4 w-4" />}
      {children}
    </button>
  )
}
