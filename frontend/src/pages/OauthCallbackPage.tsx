// Landing page for a federated sign-in.
//
// The backend finishes the authorization flow and redirects the browser here
// with the outcome. On success the local session is refreshed before sending
// the visitor to the dashboard; on failure the reason is explained and the
// visitor can retry.
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useSession } from '../session/SessionContext'
import { AuthLayout } from '../components/auth/AuthLayout'
import { AuthCard } from '../components/auth/AuthCard'
import { AuthStatus } from '../components/auth/AuthStatus'

// Maps the backend failure reasons to the resource key describing them.
const REASON_KEYS: Record<string, string> = {
  invalid_request: 'auth.oauth.reasons.invalidRequest',
  invalid_state: 'auth.oauth.reasons.invalidState',
  provider_error: 'auth.oauth.reasons.providerError',
  provider_unavailable: 'auth.oauth.reasons.providerUnavailable',
  provider_rejected: 'auth.oauth.reasons.providerRejected',
  account_unavailable: 'auth.oauth.reasons.accountUnavailable',
}

export function OauthCallbackPage() {
  const { t } = useTranslation()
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

  const reasonKey = reason !== null ? REASON_KEYS[reason] : undefined
  const errorDescription = reasonKey !== undefined ? t(reasonKey) : t('auth.oauth.fallback')

  if (failed) {
    return (
      <AuthLayout>
        <AuthCard title={t('auth.oauth.title')}>
          <AuthStatus
            variant="error"
            title={t('auth.oauth.errorTitle')}
            description={errorDescription}
          >
            <Link className="link" to="/login">
              {t('auth.common.backToSignIn')}
            </Link>
          </AuthStatus>
        </AuthCard>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <AuthCard title={t('auth.oauth.loadingTitle')}>
        <AuthStatus
          variant="info"
          title={t('auth.oauth.finishingTitle')}
          description={t('auth.common.takesAMoment')}
        />
      </AuthCard>
    </AuthLayout>
  )
}
