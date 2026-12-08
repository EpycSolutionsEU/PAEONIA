// Public account creation page.
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useSession } from '../session/SessionContext'
import { getErrorMessage } from '../lib/api'
import { isValidEmail, MIN_PASSWORD_LENGTH } from '../lib/validation'
import { AuthLayout } from '../components/auth/AuthLayout'
import { AuthCard } from '../components/auth/AuthCard'
import { AuthInput } from '../components/auth/AuthInput'
import { PasswordInput } from '../components/auth/PasswordInput'
import { PasswordStrength } from '../components/auth/PasswordStrength'
import { AuthButton } from '../components/auth/AuthButton'
import { AuthFeedback } from '../components/auth/AuthFeedback'
import { AuthStatus } from '../components/auth/AuthStatus'
import { ProviderButtons } from '../components/auth/ProviderButtons'

interface FieldErrors {
  email?: string
  password?: string
}

export function RegisterPage() {
  const { register } = useSession()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [displayName, setDisplayName] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  // Holds the address a verification email was sent to; when set, the form is
  // replaced by the "check your inbox" state.
  const [verificationSentTo, setVerificationSentTo] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (submitting) return

    const nextErrors: FieldErrors = {}
    if (email.trim().length === 0) {
      nextErrors.email = 'Enter your email address.'
    } else if (!isValidEmail(email)) {
      nextErrors.email = 'Enter a valid email address.'
    }
    if (password.length === 0) {
      nextErrors.password = 'Choose a password.'
    } else if (password.length < MIN_PASSWORD_LENGTH) {
      nextErrors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`
    }
    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setError(null)
    setSubmitting(true)
    try {
      const trimmedName = displayName.trim()
      const result = await register({
        email: email.trim(),
        password,
        ...(trimmedName.length > 0 ? { displayName: trimmedName } : {}),
      })
      if (result.emailVerificationSent) {
        setVerificationSentTo(email.trim())
        return
      }
      navigate('/', { replace: true })
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setSubmitting(false)
    }
  }

  if (verificationSentTo !== null) {
    return (
      <AuthLayout>
        <AuthCard title="Verify your email">
          <AuthStatus
            variant="success"
            title="Your account is ready"
            description={`We sent a verification link to ${verificationSentTo}. Open it to activate full access to your account.`}
          >
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={() => navigate('/', { replace: true })}
            >
              Continue to dashboard
            </button>
          </AuthStatus>
        </AuthCard>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <AuthCard
        title="Create your account"
        description="Set up your account to get started."
        footer={
          <>
            Already have an account?{' '}
            <Link className="link" to="/login">
              Sign in
            </Link>
          </>
        }
      >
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
            error={fieldErrors.email}
          />
          <AuthInput
            label="Display name"
            name="displayName"
            autoComplete="nickname"
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            hint="Optional — shown in your workspace."
          />
          <div>
            <PasswordInput
              label="Password"
              name="password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              error={fieldErrors.password}
              hint={`At least ${MIN_PASSWORD_LENGTH} characters.`}
            />
            <PasswordStrength password={password} />
          </div>
          {error !== null && <AuthFeedback variant="error">{error}</AuthFeedback>}
          <AuthButton loading={submitting}>
            {submitting ? 'Creating account…' : 'Create account'}
          </AuthButton>
        </form>
        <ProviderButtons label="Or sign up with" />
      </AuthCard>
    </AuthLayout>
  )
}
