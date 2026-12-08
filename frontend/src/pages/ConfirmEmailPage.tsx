// Confirms a pending email address change from the link sent to the new inbox.
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { api, getErrorMessage } from '../lib/api'
import { useSession } from '../session/SessionContext'
import { AuthLayout } from '../components/auth/AuthLayout'
import { AuthCard } from '../components/auth/AuthCard'
import { AuthStatus } from '../components/auth/AuthStatus'

type Status = 'pending' | 'success' | 'error'

export function ConfirmEmailPage() {
  const { t } = useTranslation()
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
        <AuthCard title={t('auth.confirmEmail.title')}>
          <AuthStatus
            variant="info"
            title={t('auth.confirmEmail.confirmingTitle')}
            description={t('auth.common.takesAMoment')}
          />
        </AuthCard>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <AuthCard title={t('auth.confirmEmail.title')}>
        {status === 'success' ? (
          <AuthStatus
            variant="success"
            title={t('auth.confirmEmail.successTitle')}
            description={
              newEmail !== null
                ? t('auth.confirmEmail.successWithEmail', { email: newEmail })
                : t('auth.confirmEmail.successGeneric')
            }
          >
            <Link className="btn btn-primary btn-block" to="/">
              {t('auth.common.continue')}
            </Link>
          </AuthStatus>
        ) : (
          <AuthStatus
            variant="error"
            title={t('auth.confirmEmail.errorTitle')}
            description={message.length > 0 ? message : t('auth.confirmEmail.errorDescription')}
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
