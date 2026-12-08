// Confirms a pending email address change from the link sent to the new inbox.
import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, getErrorMessage } from '../lib/api'
import { useSession } from '../session/SessionContext'
import { AuthLayout } from '../components/auth/AuthLayout'
import { AuthCard } from '../components/auth/AuthCard'
import { AuthStatus } from '../components/auth/AuthStatus'

type Status = 'pending' | 'success' | 'error'

export function ConfirmEmailPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token') ?? ''
  const { refresh } = useSession()
  const [status, setStatus] = useState<Status>(token.length > 0 ? 'pending' : 'error')
  const [message, setMessage] = useState<string>('')
  const [newEmail, setNewEmail] = useState<string | null>(null)
  const started = useRef(false)

  useEffect(() => {
    if (token.length === 0 || started.current) return
    started.current = true

    api
      .confirmEmailChange(token)
      .then(async (result) => {
        setNewEmail(result.user.email)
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
        <AuthCard title="Confirm email change">
          <AuthStatus
            variant="info"
            title="Confirming your new email…"
            description="This only takes a moment."
          />
        </AuthCard>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <AuthCard title="Confirm email change">
        {status === 'success' ? (
          <AuthStatus
            variant="success"
            title="Email updated"
            description={
              newEmail !== null
                ? `Your account email is now ${newEmail}. You can keep using this address to sign in.`
                : 'Your account email has been updated.'
            }
          >
            <Link className="btn btn-primary btn-block" to="/">
              Continue
            </Link>
          </AuthStatus>
        ) : (
          <AuthStatus
            variant="error"
            title="We could not confirm this link"
            description={
              message.length > 0
                ? message
                : 'This link is incomplete, invalid or has expired. Start the email change again from your account settings.'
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
