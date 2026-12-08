// Public page to set a new password from a reset link.
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, getErrorMessage } from '../lib/api'
import { MIN_PASSWORD_LENGTH } from '../lib/validation'
import { AuthLayout } from '../components/auth/AuthLayout'
import { AuthCard } from '../components/auth/AuthCard'
import { PasswordInput } from '../components/auth/PasswordInput'
import { PasswordStrength } from '../components/auth/PasswordStrength'
import { AuthButton } from '../components/auth/AuthButton'
import { AuthFeedback } from '../components/auth/AuthFeedback'
import { AuthStatus } from '../components/auth/AuthStatus'

interface FieldErrors {
  password?: string
  confirm?: string
}

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [done, setDone] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (submitting) return

    const nextErrors: FieldErrors = {}
    if (password.length === 0) {
      nextErrors.password = 'Choose a new password.'
    } else if (password.length < MIN_PASSWORD_LENGTH) {
      nextErrors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`
    }
    if (confirm.length === 0) {
      nextErrors.confirm = 'Repeat your new password.'
    } else if (confirm !== password) {
      nextErrors.confirm = 'The passwords do not match.'
    }
    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setError(null)
    setSubmitting(true)
    try {
      await api.resetPassword({ token, password })
      setDone(true)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setSubmitting(false)
    }
  }

  if (token.length === 0) {
    return (
      <AuthLayout>
        <AuthCard title="Reset link required">
          <AuthStatus
            variant="error"
            title="This link is incomplete"
            description="The reset link is missing its token. Request a new link to continue."
          >
            <Link className="link" to="/forgot-password">
              Request a new link
            </Link>
          </AuthStatus>
        </AuthCard>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <AuthCard
        title={done ? 'Password updated' : 'Choose a new password'}
        description={done ? undefined : 'Pick a strong password you have not used before.'}
        footer={
          <Link className="link" to="/login">
            Back to sign in
          </Link>
        }
      >
        {done ? (
          <AuthStatus
            variant="success"
            title="Your password has been reset"
            description="All other sessions were signed out. You can now sign in with your new password."
          >
            <Link className="btn btn-primary btn-block" to="/login">
              Sign in
            </Link>
          </AuthStatus>
        ) : (
          <form className="space-y-4" onSubmit={handleSubmit} noValidate>
            <div>
              <PasswordInput
                label="New password"
                name="password"
                autoComplete="new-password"
                required
                autoFocus
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                error={fieldErrors.password}
                hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
              />
              <PasswordStrength password={password} />
            </div>
            <PasswordInput
              label="Confirm new password"
              name="confirm"
              autoComplete="new-password"
              required
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              error={fieldErrors.confirm}
            />
            {error !== null && <AuthFeedback variant="error">{error}</AuthFeedback>}
            <AuthButton loading={submitting}>
              {submitting ? 'Updating password…' : 'Update password'}
            </AuthButton>
          </form>
        )}
      </AuthCard>
    </AuthLayout>
  )
}
