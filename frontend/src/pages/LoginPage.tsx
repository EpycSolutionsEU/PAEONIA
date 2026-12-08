// Public sign-in page.
import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useSession } from '../session/SessionContext'
import { getErrorMessage, isTwoFactorChallenge } from '../lib/api'
import { signInWithPasskey, webAuthnSupported } from '../lib/passkeys'
import { isValidEmail } from '../lib/validation'
import { AuthLayout } from '../components/auth/AuthLayout'
import { AuthCard } from '../components/auth/AuthCard'
import { AuthInput } from '../components/auth/AuthInput'
import { PasswordInput } from '../components/auth/PasswordInput'
import { AuthButton } from '../components/auth/AuthButton'
import { AuthFeedback } from '../components/auth/AuthFeedback'
import { ProviderButtons } from '../components/auth/ProviderButtons'
import type { MfaChallengeState } from './MfaChallengePage'

interface FieldErrors {
  email?: string
  password?: string
}

const PASSKEY_SUPPORTED = webAuthnSupported()

export function LoginPage() {
  const { login, completeAuthentication, sessionExpired } = useSession()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({})
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [passkeyBusy, setPasskeyBusy] = useState(false)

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
      const result = await login({ email: email.trim(), password })
      if (isTwoFactorChallenge(result)) {
        const state: MfaChallengeState = {
          challengeToken: result.challengeToken,
          methods: result.methods,
          passkeys: result.passkeys,
          email: email.trim(),
        }
        navigate('/mfa', { replace: true, state })
        return
      }
      navigate('/', { replace: true })
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setSubmitting(false)
    }
  }

  async function handlePasskey(): Promise<void> {
    if (passkeyBusy) return
    if (!isValidEmail(email)) {
      setFieldErrors({ email: 'Enter the email address of your account first.' })
      return
    }
    setFieldErrors({})
    setError(null)
    setPasskeyBusy(true)
    try {
      const user = await signInWithPasskey(email.trim())
      completeAuthentication(user)
      navigate('/', { replace: true })
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setPasskeyBusy(false)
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
            autoComplete="email webauthn"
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
          <div className="flex justify-end">
            <Link className="link text-xs" to="/forgot-password">
              Forgot password?
            </Link>
          </div>
          {error !== null && <AuthFeedback variant="error">{error}</AuthFeedback>}
          <AuthButton loading={submitting}>{submitting ? 'Signing in…' : 'Sign in'}</AuthButton>
        </form>
        {PASSKEY_SUPPORTED && (
          <div className="mt-4">
            <AuthButton
              type="button"
              variant="secondary"
              loading={passkeyBusy}
              onClick={() => void handlePasskey()}
            >
              {passkeyBusy ? 'Waiting for your passkey…' : 'Sign in with a passkey'}
            </AuthButton>
          </div>
        )}
        <ProviderButtons />
      </AuthCard>
    </AuthLayout>
  )
}
