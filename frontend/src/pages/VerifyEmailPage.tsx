// Confirms an email address from a verification link.
//
// The page verifies the token automatically once it loads; the visitor only
// sees the outcome. When a session exists the local user is refreshed so the
// verified state is reflected immediately.
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, getErrorMessage } from '../lib/api'
import { useSession } from '../session/SessionContext'
import { AuthLayout } from '../components/auth/AuthLayout'
import { AuthCard } from '../components/auth/AuthCard'
import { AuthStatus } from '../components/auth/AuthStatus'

type Status = 'pending' | 'success' | 'error'

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const { refresh } = useSession()
  const [status, setStatus] = useState<Status>(token.length > 0 ? 'pending' : 'error')
  const [message, setMessage] = useState<string>('')
  const started = useRef(false)

  useEffect(() => {
    if (token.length === 0 || started.current) return
    started.current = true

    api
      .verifyEmail(token)
      .then(async () => {
        await refresh().catch(() => null)
        setStatus('success')
      })
      .catch((cause: unknown) => {
        setMessage(getErrorMessage(cause))
        setStatus('error')
      })
  }, [token, refresh])

  if (status === 'pending') {
    return (
      <AuthLayout>
        <AuthCard title="Email verification">
          <AuthStatus
            variant="info"
            title="Verifying your email…"
            description="This only takes a moment."
          />
        </AuthCard>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <AuthCard title="Email verification">
        {status === 'success' ? (
          <AuthStatus
            variant="success"
            title="Email verified"
            description="Thanks for confirming your address. Your account is fully activated."
          >
            <Link className="btn btn-primary btn-block" to="/">
              Continue
            </Link>
          </AuthStatus>
        ) : (
          <AuthStatus
            variant="error"
            title="We could not verify this link"
            description={
              message.length > 0
                ? message
                : 'This link is incomplete, invalid or has expired. Request a new verification email from your account.'
            }
          >
            <Link className="link" to="/login">
              Back to sign in
            </Link>
          </AuthStatus>
        )}
      </AuthCard>
    </AuthLayout>
  )
}
