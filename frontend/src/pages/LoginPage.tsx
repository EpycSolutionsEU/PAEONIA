// Public sign-in page.
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useSession } from '../session/SessionContext'
import { getErrorMessage } from '../lib/api'
import { isValidEmail } from '../lib/validation'
import { AuthLayout } from '../components/auth/AuthLayout'
import { AuthCard } from '../components/auth/AuthCard'
import { AuthInput } from '../components/auth/AuthInput'
import { PasswordInput } from '../components/auth/PasswordInput'
import { AuthButton } from '../components/auth/AuthButton'
import { AuthFeedback } from '../components/auth/AuthFeedback'

interface FieldErrors {
  email?: string
  password?: string
}

export function LoginPage() {
  const { login, sessionExpired } = useSession()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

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
      nextErrors.password = 'Enter your password.'
    }
    setFieldErrors(nextErrors)
    if (Object.keys(nextErrors).length > 0) return

    setError(null)
    setSubmitting(true)
    try {
      await login({ email, password })
      navigate('/', { replace: true })
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout>
      <AuthCard
        title="Welcome back"
        description="Sign in to continue to your workspace."
        footer={
          <>
            No account yet?{' '}
            <Link className="link" to="/register">
              Create one
            </Link>
          </>
        }
      >
        <form className="space-y-4" onSubmit={handleSubmit} noValidate>
          {sessionExpired && (
            <AuthFeedback variant="info">
              Your session has ended. Please sign in again.
            </AuthFeedback>
          )}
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
          <PasswordInput
            label="Password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            error={fieldErrors.password}
          />
          {error !== null && <AuthFeedback variant="error">{error}</AuthFeedback>}
          <AuthButton loading={submitting}>{submitting ? 'Signing in…' : 'Sign in'}</AuthButton>
        </form>
      </AuthCard>
    </AuthLayout>
  )
}
