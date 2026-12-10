// Account security hub: password, email, two-factor, passkeys and sessions.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { UserRound } from 'lucide-react'
import { api, getErrorMessage } from '../lib/api'
import { useSession } from '../session/SessionContext'
import { EmailSection } from '../components/security/EmailSection'
import { LinkedAccountsSection } from '../components/security/LinkedAccountsSection'
import { PasskeysSection } from '../components/security/PasskeysSection'
import { PasswordSection } from '../components/security/PasswordSection'
import { SessionsSection } from '../components/security/SessionsSection'
import { TwoFactorSection } from '../components/security/TwoFactorSection'
import { SectionNav } from '../components/navigation/SectionNav'

export function SecurityPage() {
  const { t } = useTranslation()
  const { user, refresh } = useSession()
  const [resending, setResending] = useState(false)
  const [resent, setResent] = useState<string | null>(null)
  const [resendError, setResendError] = useState<string | null>(null)

  async function handleResend(): Promise<void> {
    if (resending) return
    setResending(true)
    setResendError(null)
    setResent(null)
    try {
      const result = await api.resendVerification()
      if (result.alreadyVerified) {
        setResent(t('security.page.verify.alreadyVerified'))
        await refresh()
      } else {
        setResent(t('security.page.verify.sent'))
      }
    } catch (cause) {
      setResendError(getErrorMessage(cause))
    } finally {
      setResending(false)
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {t('security.page.title')}
          </h1>
          <p className="mt-1.5 text-sm text-muted">{t('security.page.subtitle')}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <SectionNav
            links={[{ to: '/account', labelKey: 'app.sections.profile', icon: UserRound }]}
          />
        </div>
      </header>

      {user !== null && !user.emailVerified && (
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">
              {t('security.page.verify.title')}
            </p>
            <p className="text-sm text-muted">
              {t('security.page.verify.description', { email: user.email })}
            </p>
            {resendError !== null && <p className="field-error">{resendError}</p>}
            {resent !== null && <p className="field-hint text-success">{resent}</p>}
          </div>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={resending}
            onClick={() => void handleResend()}
          >
            {resending ? t('security.page.verify.resending') : t('security.page.verify.resend')}
          </button>
        </div>
      )}

      <PasswordSection />
      <EmailSection />
      <TwoFactorSection />
      <PasskeysSection />
      <LinkedAccountsSection />
      <SessionsSection />
    </div>
  )
}
