// Presentational result state for flows that finish without a form, such as
// email verification, email confirmation and password reset.
//
// A single status glyph plus a short message keeps this state visually part of
// the same authentication frame rather than a separate screen.
import type { ReactNode } from 'react'
import { Spinner } from './Spinner'

type AuthStatusVariant = 'success' | 'error' | 'info'

interface AuthStatusProps {
  variant: AuthStatusVariant
  title: string
  description?: string
  children?: ReactNode
}

const VARIANT_STYLES: Record<AuthStatusVariant, string> = {
  success: 'bg-success/15 text-success',
  error: 'bg-danger/15 text-danger',
  info: 'bg-info/15 text-info',
}

export function AuthStatus({ variant, title, description, children }: AuthStatusProps) {
  return (
    <div className="space-y-5 text-center" role={variant === 'error' ? 'alert' : 'status'}>
      <span
        className={`mx-auto grid h-12 w-12 place-items-center rounded-full ${VARIANT_STYLES[variant]}`}
        aria-hidden="true"
      >
        <StatusGlyph variant={variant} />
      </span>
      <div className="space-y-1.5">
        <h2 className="text-xl font-semibold tracking-tight text-foreground">{title}</h2>
        {description !== undefined && (
          <p className="text-sm leading-relaxed text-muted">{description}</p>
        )}
      </div>
      {children !== undefined && <div className="space-y-3 pt-1">{children}</div>}
    </div>
  )
}

function StatusGlyph({ variant }: { variant: AuthStatusVariant }) {
  if (variant === 'info') {
    return <Spinner className="h-5 w-5" />
  }

  if (variant === 'error') {
    return (
      <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
        <path
          d="M12 8v5"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        />
        <circle cx="12" cy="16.4" r="1" fill="currentColor" />
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none">
      <path
        d="M6.5 12.5 10.5 16.5 17.5 8.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
