// Primary submit button with a built-in loading state.
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Spinner } from './Spinner'

interface AuthButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  loading?: boolean
  children: ReactNode
}

export function AuthButton({
  loading = false,
  disabled,
  children,
  className,
  ...props
}: AuthButtonProps) {
  const classes = ['btn', 'btn-primary', 'btn-block', className ?? '']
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
