// Public page to request a password reset link.
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { api, getErrorMessage } from '../lib/api'
import { isValidEmail } from '../lib/validation'
import { AuthLayout } from '../components/auth/AuthLayout'
import { AuthCard } from '../components/auth/AuthCard'
import { AuthInput } from '../components/auth/AuthInput'
import { AuthButton } from '../components/auth/AuthButton'
import { AuthFeedback } from '../components/auth/AuthFeedback'
import { AuthStatus } from '../components/auth/AuthStatus'

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [fieldError, setFieldError] = useState<string | undefined>(undefined)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (submitting) return

    if (email.trim().length === 0) {
      setFieldError('Enter your email address.')
      return
    }
    if (!isValidEmail(email)) {
      setFieldError('Enter a valid email address.')
      return
    }
    setFieldError(undefined)
    setError(null)
    setSubmitting(true)
    try {
      await api.requestPasswordReset(email.trim())
      setSent(true)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout>
      <AuthCard
        title="Reset your password"
        description={
          sent ? undefined : 'Enter your email and we will send you a reset link.'
        }
        footer={
          <Link className="link" to="/login">
            Back to sign in
          </Link>
        }
      >
        {sent ? (
          <AuthStatus
            variant="success"
            title="Check your inbox"
            description={`If an account exists for ${email.trim()}, a password reset link is on its way. The link expires shortly, so use it soon.`}
          >
            <Link className="link" to="/login">
              Return to sign in
            </Link>
          </AuthStatus>
        ) : (
          <form className="space-y-4" onSubmit={handleSubmit} noValidate>
            <AuthInput
              label="Email"
              type="email"
              name="email"
              autoComplete="email"
              required
              autoFocus
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              error={fieldError}
            />
            {error !== null && <AuthFeedback variant="error">{error}</AuthFeedback>}
            <AuthButton loading={submitting}>
              {submitting ? 'Sending link…' : 'Send reset link'}
            </AuthButton>
          </form>
        )}
      </AuthCard>
    </AuthLayout>
  )
}
