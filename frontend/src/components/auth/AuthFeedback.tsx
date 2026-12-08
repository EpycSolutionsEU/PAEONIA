// Inline feedback banner for authentication forms.
import type { ReactNode } from 'react'

export type AuthFeedbackVariant = 'error' | 'success' | 'info'

interface AuthFeedbackProps {
  variant?: AuthFeedbackVariant
  children: ReactNode
}

const VARIANT_CLASS: Record<AuthFeedbackVariant, string> = {
  error: 'alert-danger',
  success: 'alert-success',
  info: 'alert-info',
}

export function AuthFeedback({ variant = 'error', children }: AuthFeedbackProps) {
  return (
    <div className={VARIANT_CLASS[variant]} role={variant === 'error' ? 'alert' : 'status'}>
      {children}
    </div>
  )
}
