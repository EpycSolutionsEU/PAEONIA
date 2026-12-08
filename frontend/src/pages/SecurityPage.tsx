// Account security hub: password, email, two-factor, passkeys and sessions.
import { useState } from 'react'
import { api, getErrorMessage } from '../lib/api'
import { useSession } from '../session/SessionContext'
import { EmailSection } from '../components/security/EmailSection'
import { LinkedAccountsSection } from '../components/security/LinkedAccountsSection'
import { PasskeysSection } from '../components/security/PasskeysSection'
import { PasswordSection } from '../components/security/PasswordSection'
import { SessionsSection } from '../components/security/SessionsSection'
import { TwoFactorSection } from '../components/security/TwoFactorSection'

export function SecurityPage() {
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
        setResent('Your email address is already verified.')
        await refresh()
      } else {
        setResent('Verification email sent — check your inbox.')
      }
    } catch (cause) {
      setResendError(getErrorMessage(cause))
    } finally {
      setResending(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">Security</h1>
        <p className="mt-1 text-sm text-muted">
          Manage how you sign in and keep your account safe.
        </p>
      </div>

      {user !== null && !user.emailVerified && (
        <div className="card flex flex-wrap items-center justify-between gap-3 p-4">
          <div className="space-y-1">
            <p className="text-sm font-medium text-foreground">Verify your email address</p>
            <p className="text-sm text-muted">
              Confirm {user.email} to unlock all account features.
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
            {resending ? 'Sending…' : 'Resend verification email'}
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
