// Confirms an email address from a verification link.
//
// The page verifies the token automatically once it loads; the visitor only
// sees the outcome. When a session exists the local user is refreshed so the
// verified state is reflected immediately.
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { api, getErrorMessage } from '../lib/api'
import { useSession } from '../session/SessionContext'
import { AuthLayout } from '../components/auth/AuthLayout'
import { AuthCard } from '../components/auth/AuthCard'
import { AuthStatus } from '../components/auth/AuthStatus'

type Status = 'pending' | 'success' | 'error'

export function VerifyEmailPage() {
  const { t } = useTranslation()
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
        <AuthCard title={t('auth.verifyEmail.title')}>
          <AuthStatus
            variant="info"
            title={t('auth.verifyEmail.verifyingTitle')}
            description={t('auth.common.takesAMoment')}
          />
        </AuthCard>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <AuthCard title={t('auth.verifyEmail.title')}>
        {status === 'success' ? (
          <AuthStatus
            variant="success"
            title={t('auth.verifyEmail.successTitle')}
            description={t('auth.verifyEmail.successDescription')}
          >
            <Link className="btn btn-primary btn-block" to="/">
              {t('auth.common.continue')}
            </Link>
          </AuthStatus>
        ) : (
          <AuthStatus
            variant="error"
            title={t('auth.verifyEmail.errorTitle')}
            description={message.length > 0 ? message : t('auth.verifyEmail.errorDescription')}
          >
            <Link className="link" to="/login">
              {t('auth.common.backToSignIn')}
            </Link>
          </AuthStatus>
        )}
      </AuthCard>
    </AuthLayout>
  )
}
