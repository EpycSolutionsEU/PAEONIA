// Landing page for a federated sign-in.
//
// The backend finishes the authorization flow and redirects the browser here
// with the outcome. On success the local session is refreshed before sending
// the visitor to the dashboard; on failure the reason is explained and the
// visitor can retry.
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useSession } from '../session/SessionContext'
import { AuthLayout } from '../components/auth/AuthLayout'
import { AuthCard } from '../components/auth/AuthCard'
import { AuthStatus } from '../components/auth/AuthStatus'

// Maps the backend failure reasons to a message a visitor can act on.
const REASON_MESSAGES: Record<string, string> = {
  invalid_request: 'The sign-in response was incomplete. Please try again.',
  invalid_state: 'This sign-in attempt has expired. Please start again.',
  provider_error: 'The provider reported that the sign-in was cancelled or denied.',
  provider_unavailable: 'This sign-in provider is no longer available.',
  provider_rejected: 'The provider could not verify your account.',
  account_unavailable: 'This account cannot be used to sign in.',
}

export function OauthCallbackPage() {
  const [searchParams] = useSearchParams()
  const status = searchParams.get('status')
  const reason = searchParams.get('reason')
  const { refresh } = useSession()
  const navigate = useNavigate()
  const started = useRef(false)
  const [failed, setFailed] = useState(status === 'error')

  useEffect(() => {
    if (status !== 'success' || started.current) return
    started.current = true

    refresh()
      .then((user) => {
        if (user !== null) {
          navigate('/', { replace: true })
        } else {
          setFailed(true)
        }
      })
      .catch(() => {
        setFailed(true)
      })
  }, [status, refresh, navigate])

  if (failed) {
    return (
      <AuthLayout>
        <AuthCard title="Sign-in could not be completed">
          <AuthStatus
            variant="error"
            title="We could not sign you in"
            description={
              (reason !== null ? REASON_MESSAGES[reason] : undefined) ??
              'Something went wrong during sign-in. Please try again.'
            }
          >
            <Link className="link" to="/login">
              Back to sign in
            </Link>
          </AuthStatus>
        </AuthCard>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <AuthCard title="Signing you in">
        <AuthStatus
          variant="info"
          title="Finishing sign-in…"
          description="This only takes a moment."
        />
      </AuthCard>
    </AuthLayout>
  )
}
