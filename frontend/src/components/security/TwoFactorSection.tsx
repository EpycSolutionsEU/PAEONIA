// Two-factor authentication panel: status, authenticator setup, email codes,
// the preferred method and backup codes.
import { useCallback, useEffect, useState } from 'react'
import { api, getErrorMessage } from '../../lib/api'
import type { TwoFactorMethod, TwoFactorStatus } from '../../lib/api'
import { AuthInput } from '../auth/AuthInput'
import { AuthFeedback } from '../auth/AuthFeedback'
import { VerificationCodeInput } from '../auth/VerificationCodeInput'
import { BackupCodesPanel } from './BackupCodesPanel'
import { CopyButton } from './CopyButton'
import { SecuritySection } from './SecuritySection'

// Actions that must be confirmed with the account password.
type ProtectedAction = 'enable-email' | 'disable-email' | 'regenerate-backup' | 'disable-totp'

const ACTION_LABELS: Record<ProtectedAction, { title: string; confirm: string }> = {
  'enable-email': { title: 'Enable email codes', confirm: 'Enable' },
  'disable-email': { title: 'Disable email codes', confirm: 'Disable' },
  'regenerate-backup': { title: 'Regenerate backup codes', confirm: 'Regenerate' },
  'disable-totp': { title: 'Disable authenticator app', confirm: 'Disable' },
}

export function TwoFactorSection() {
  const [status, setStatus] = useState<TwoFactorStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const [setup, setSetup] = useState<{ secret: string; otpauthUri: string } | null>(null)
  const [setupCode, setSetupCode] = useState('')
  const [setupBusy, setSetupBusy] = useState(false)
  const [setupError, setSetupError] = useState<string | null>(null)
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null)

  const [pendingAction, setPendingAction] = useState<ProtectedAction | null>(null)
  const [actionPassword, setActionPassword] = useState('')
  const [actionBusy, setActionBusy] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const loadStatus = useCallback(async (): Promise<void> => {
    const result = await api.getTwoFactor()
    setStatus(result.status)
  }, [])

  useEffect(() => {
    let active = true
    api
      .getTwoFactor()
      .then((result) => {
        if (active) setStatus(result.status)
      })
      .catch((cause: unknown) => {
        if (active) setError(getErrorMessage(cause))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function startTotpSetup(): Promise<void> {
    setError(null)
    setNotice(null)
    setSetupError(null)
    setSetupBusy(true)
    try {
      const result = await api.setupTotp()
      setSetup(result)
      setSetupCode('')
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setSetupBusy(false)
    }
  }

  async function activateTotp(): Promise<void> {
    if (setupCode.length < 6) {
      setSetupError('Enter the 6-digit code shown by your authenticator app.')
      return
    }
    setSetupError(null)
    setSetupBusy(true)
    try {
      const result = await api.activateTotp(setupCode)
      setBackupCodes(result.backupCodes)
      setSetup(null)
      setSetupCode('')
      setNotice('Two-factor authentication is now enabled.')
      await loadStatus()
    } catch (cause) {
      setSetupError(getErrorMessage(cause))
    } finally {
      setSetupBusy(false)
    }
  }

  function beginAction(action: ProtectedAction): void {
    setPendingAction(action)
    setActionPassword('')
    setActionError(null)
    setNotice(null)
  }

  async function confirmAction(): Promise<void> {
    if (pendingAction === null) return
    if (actionPassword.length === 0) {
      setActionError('Enter your password.')
      return
    }
    setActionError(null)
    setActionBusy(true)
    try {
      if (pendingAction === 'enable-email') {
        await api.setEmailOtp(true, actionPassword)
      } else if (pendingAction === 'disable-email') {
        await api.setEmailOtp(false, actionPassword)
      } else if (pendingAction === 'disable-totp') {
        await api.disableTotp(actionPassword)
      } else {
        const result = await api.regenerateBackupCodes(actionPassword)
        setBackupCodes(result.backupCodes)
      }
      setPendingAction(null)
      setActionPassword('')
      await loadStatus()
    } catch (cause) {
      setActionError(getErrorMessage(cause))
    } finally {
      setActionBusy(false)
    }
  }

  async function changePreferred(method: TwoFactorMethod | null): Promise<void> {
    setError(null)
    try {
      await api.setPreferredMethod(method)
      await loadStatus()
    } catch (cause) {
      setError(getErrorMessage(cause))
    }
  }

  if (loading) {
    return (
      <SecuritySection title="Two-factor authentication">
        <p className="text-sm text-muted">Loading two-factor settings…</p>
      </SecuritySection>
    )
  }

  return (
    <SecuritySection
      title="Two-factor authentication"
      description="Add a second step to protect your account when signing in."
    >
      {status === null ? (
        error !== null ? (
          <AuthFeedback variant="error">{error}</AuthFeedback>
        ) : null
      ) : (
        <div className="space-y-5">
          <dl className="grid gap-3 sm:grid-cols-2">
            <StatusRow label="Authenticator app" enabled={status.totpEnabled} />
            <StatusRow label="Email codes" enabled={status.emailOtpEnabled} />
            <StatusRow label="Passkeys" enabled={status.passkeys > 0} detail={`${status.passkeys}`} />
            <StatusRow
              label="Backup codes"
              enabled={status.backupCodesRemaining > 0}
              detail={`${status.backupCodesRemaining} remaining`}
            />
          </dl>

          {error !== null && <AuthFeedback variant="error">{error}</AuthFeedback>}
          {notice !== null && <AuthFeedback variant="success">{notice}</AuthFeedback>}
          {backupCodes !== null && (
            <BackupCodesPanel codes={backupCodes} onDismiss={() => setBackupCodes(null)} />
          )}

          <div className="space-y-3 border-t border-border pt-4">
            {status.totpEnabled ? (
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => beginAction('regenerate-backup')}
                >
                  Regenerate backup codes
                </button>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  onClick={() => beginAction('disable-totp')}
                >
                  Disable authenticator app
                </button>
              </div>
            ) : setup === null ? (
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={setupBusy}
                onClick={() => void startTotpSetup()}
              >
                {setupBusy ? 'Preparing…' : 'Set up authenticator app'}
              </button>
            ) : (
              <div className="space-y-4 rounded-lg border border-border bg-surface-muted p-4">
                <div className="space-y-2">
                  <p className="text-sm text-foreground">
                    Add this secret to your authenticator app, then enter the generated code.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="rounded bg-surface px-2 py-1 font-mono text-sm break-all text-foreground">
                      {setup.secret}
                    </code>
                    <CopyButton value={setup.secret} label="Copy secret" />
                  </div>
                  <details className="text-xs text-muted">
                    <summary className="cursor-pointer">Show setup link</summary>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <code className="rounded bg-surface px-2 py-1 font-mono break-all text-foreground">
                        {setup.otpauthUri}
                      </code>
                      <CopyButton value={setup.otpauthUri} label="Copy link" />
                    </div>
                  </details>
                </div>
                <VerificationCodeInput
                  label="Verification code"
                  value={setupCode}
                  onChange={setSetupCode}
                  disabled={setupBusy}
                  error={setupError ?? undefined}
                />
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={setupBusy}
                    onClick={() => void activateTotp()}
                  >
                    {setupBusy ? 'Verifying…' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={setupBusy}
                    onClick={() => {
                      setSetup(null)
                      setSetupCode('')
                      setSetupError(null)
                    }}
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {!status.emailOtpEnabled ? (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => beginAction('enable-email')}
              >
                Enable email codes
              </button>
            ) : (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => beginAction('disable-email')}
              >
                Disable email codes
              </button>
            )}

            {status.totpEnabled && status.emailOtpEnabled && (
              <div className="max-w-xs">
                <label className="label" htmlFor="preferred-method">
                  Preferred method
                </label>
                <select
                  id="preferred-method"
                  className="input"
                  value={status.preferredMethod ?? 'none'}
                  onChange={(event) => {
                    const value = event.target.value
                    void changePreferred(value === 'none' ? null : (value as TwoFactorMethod))
                  }}
                >
                  <option value="none">No preference</option>
                  <option value="totp">Authenticator app</option>
                  <option value="email">Email codes</option>
                </select>
              </div>
            )}
          </div>

          {pendingAction !== null && (
            <div className="space-y-3 rounded-lg border border-border bg-surface-muted p-4">
              <p className="text-sm font-medium text-foreground">
                {ACTION_LABELS[pendingAction].title}
              </p>
              <AuthInput
                label="Confirm with your password"
                type="password"
                name="securityActionPassword"
                autoComplete="current-password"
                autoFocus
                value={actionPassword}
                onChange={(event) => setActionPassword(event.target.value)}
                error={actionError ?? undefined}
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={actionBusy}
                  onClick={() => void confirmAction()}
                >
                  {actionBusy ? 'Working…' : ACTION_LABELS[pendingAction].confirm}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={actionBusy}
                  onClick={() => {
                    setPendingAction(null)
                    setActionPassword('')
                    setActionError(null)
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </SecuritySection>
  )
}

function StatusRow({
  label,
  enabled,
  detail,
}: {
  label: string
  enabled: boolean
  detail?: string
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2">
      <dt className="text-sm text-foreground">{label}</dt>
      <dd className="flex items-center gap-2">
        {detail !== undefined && <span className="text-xs text-muted">{detail}</span>}
        <span className={`badge ${enabled ? 'badge-success' : 'badge-neutral'}`}>
          {enabled ? 'Enabled' : 'Off'}
        </span>
      </dd>
    </div>
  )
}
