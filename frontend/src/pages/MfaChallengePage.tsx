// Second-factor challenge shown after a password login when the account has a
// second factor enabled.
//
// The pending challenge is passed through router state; a direct visit without
// it is sent back to the sign-in page.
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { api, getErrorMessage } from '../lib/api'
import type { SecondFactorMethod, TwoFactorMethod } from '../lib/api'
import { signInWithPasskey } from '../lib/passkeys'
import { useSession } from '../session/SessionContext'
import { AuthLayout } from '../components/auth/AuthLayout'
import { AuthCard } from '../components/auth/AuthCard'
import { AuthInput } from '../components/auth/AuthInput'
import { AuthButton } from '../components/auth/AuthButton'
import { AuthDivider } from '../components/auth/AuthDivider'
import { AuthFeedback } from '../components/auth/AuthFeedback'
import { AuthMethodSelector } from '../components/auth/AuthMethodSelector'
import { VerificationCodeInput } from '../components/auth/VerificationCodeInput'

export interface MfaChallengeState {
  challengeToken: string
  methods: TwoFactorMethod[]
  passkeys: number
  email: string
}

// Maps each second factor to the resource key describing it.
const METHOD_KEYS: Record<SecondFactorMethod, string> = {
  totp: 'auth.mfa.methodTotp',
  email: 'auth.mfa.methodEmail',
  backup: 'auth.mfa.methodBackup',
}

export function MfaChallengePage() {
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const { completeAuthentication } = useSession()

  const state = location.state as MfaChallengeState | null
  const challengeToken = state?.challengeToken ?? ''
  const methods = state?.methods ?? []
  const passkeyCount = state?.passkeys ?? 0
  const email = state?.email ?? ''

  const tabs: SecondFactorMethod[] = [...methods, 'backup']
  const methodOptions = tabs.map((method) => ({ value: method, label: t(METHOD_KEYS[method]) }))
  const [activeMethod, setActiveMethod] = useState<SecondFactorMethod>(() => {
    if (methods.includes('totp')) return 'totp'
    if (methods.includes('email')) return 'email'
    return 'backup'
  })
  const [code, setCode] = useState('')
  const [backupCode, setBackupCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [emailNotice, setEmailNotice] = useState<string | null>(null)
  const [emailSending, setEmailSending] = useState(false)
  const [passkeyBusy, setPasskeyBusy] = useState(false)

  if (challengeToken.length === 0) {
    return <Navigate to="/login" replace />
  }

  function selectMethod(method: SecondFactorMethod): void {
    setActiveMethod(method)
    setError(null)
    setCode('')
    setBackupCode('')
  }

  async function handleSendEmail(): Promise<void> {
    if (emailSending) return
    setError(null)
    setEmailSending(true)
    try {
      const { sentTo } = await api.sendTwoFactorEmail(challengeToken)
      setActiveMethod('email')
      setEmailNotice(t('auth.mfa.emailSent', { destination: sentTo }))
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setEmailSending(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (submitting) return

    const value = activeMethod === 'backup' ? backupCode.trim() : code
    if (value.length < 6) {
      setError(activeMethod === 'backup' ? t('auth.mfa.errorBackup') : t('auth.mfa.errorCode'))
      return
    }

    setError(null)
    setSubmitting(true)
    try {
      const { user } = await api.completeTwoFactor({
        challengeToken,
        code: value,
        method: activeMethod,
      })
      completeAuthentication(user)
      navigate('/', { replace: true })
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setSubmitting(false)
    }
  }

  async function handlePasskey(): Promise<void> {
    if (passkeyBusy) return
    setError(null)
    setPasskeyBusy(true)
    try {
      const user = await signInWithPasskey(email)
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
        title={t('auth.mfa.title')}
        description={t('auth.mfa.description')}
        footer={
          <Link className="link" to="/login">
            {t('auth.mfa.differentAccount')}
          </Link>
        }
      >
        <div className="space-y-5">
          {passkeyCount > 0 && (
            <>
              <AuthButton
                type="button"
                variant="secondary"
                loading={passkeyBusy}
                onClick={() => void handlePasskey()}
              >
                {passkeyBusy ? t('auth.mfa.passkeyBusy') : t('auth.mfa.passkeySubmit')}
              </AuthButton>
              <AuthDivider />
            </>
          )}

          <form className="space-y-4" onSubmit={handleSubmit} noValidate>
            {tabs.length > 1 && (
              <AuthMethodSelector
                label={t('auth.fields.authenticationMethod')}
                options={methodOptions}
                value={activeMethod}
                onChange={selectMethod}
                disabled={submitting}
              />
            )}

            {activeMethod === 'backup' ? (
              <AuthInput
                label={t('auth.fields.backupCode')}
                name="backupCode"
                autoComplete="one-time-code"
                placeholder={t('auth.mfa.backupPlaceholder')}
                autoFocus
                value={backupCode}
                onChange={(event) => setBackupCode(event.target.value)}
                hint={t('auth.mfa.backupHint')}
              />
            ) : (
              <VerificationCodeInput
                label={
                  activeMethod === 'totp'
                    ? t('auth.fields.authenticatorCode')
                    : t('auth.fields.emailCode')
                }
                value={code}
                onChange={setCode}
                autoFocus
                disabled={submitting}
                hint={
                  activeMethod === 'totp' ? t('auth.mfa.codeTotpHint') : t('auth.mfa.codeEmailHint')
                }
              />
            )}

            {activeMethod === 'email' && (
              <div className="space-y-2">
                {emailNotice !== null && <p className="field-hint">{emailNotice}</p>}
                <button
                  type="button"
                  disabled={emailSending}
                  onClick={() => void handleSendEmail()}
                  className="btn btn-secondary btn-sm"
                >
                  {emailSending
                    ? t('auth.mfa.sending')
                    : emailNotice === null
                      ? t('auth.mfa.emailSend')
                      : t('auth.mfa.emailResend')}
                </button>
              </div>
            )}

            {error !== null && <AuthFeedback variant="error">{error}</AuthFeedback>}

            <AuthButton loading={submitting}>
              {submitting ? t('auth.mfa.submitting') : t('auth.mfa.submit')}
            </AuthButton>
          </form>
        </div>
      </AuthCard>
    </AuthLayout>
  )
}
