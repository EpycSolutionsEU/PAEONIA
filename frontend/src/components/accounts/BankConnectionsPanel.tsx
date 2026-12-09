// Bank connections panel.
//
// Shows every connection the signed-in user has with the open-banking provider:
// its institution, status, how many accounts it provides and when it was last
// synchronised. Each connection can be synchronised, renewed after an expired
// consent or disconnected. Credentials never appear here; only the status the
// backend exposes.
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Landmark, Link, LoaderCircle, RefreshCw, ShieldCheck, Unplug } from 'lucide-react'
import { api, getErrorMessage } from '../../lib/api'
import type { BankingOverview, BankConnection, ConnectionStatus, OpenBankingMode } from '../../lib/api'
import { formatDate } from '../../lib/format'
import { Panel, PanelMessage, PanelSkeleton } from '../dashboard/Panel'

interface BankConnectionsPanelProps {
  overview: BankingOverview | null
  loading: boolean
  error: string | null
  onRefresh: () => void
  onError: (message: string) => void
}

const MODE_KEY: Record<OpenBankingMode, string> = {
  mock: 'profile.accounts.connection.modeMock',
  sandbox: 'profile.accounts.connection.modeSandbox',
  production: 'profile.accounts.connection.modeProduction',
}

export function BankConnectionsPanel({
  overview,
  loading,
  error,
  onRefresh,
  onError,
}: BankConnectionsPanelProps) {
  const { t } = useTranslation()
  const [syncingId, setSyncingId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  function sync(connection: BankConnection): void {
    setSyncingId(connection.id)
    void api
      .syncBankConnection(connection.id)
      .then(() => {
        onRefresh()
      })
      .catch((cause: unknown) => {
        onError(getErrorMessage(cause))
      })
      .finally(() => {
        setSyncingId(null)
      })
  }

  function renew(connection: BankConnection): void {
    setBusyId(connection.id)
    void api
      .reauthorizeBankConnection(connection.id)
      .then((result) => {
        // On success the browser leaves the app for the provider's page, so the
        // button intentionally stays busy.
        window.location.assign(result.authorizationUrl)
      })
      .catch((cause: unknown) => {
        setBusyId(null)
        onError(getErrorMessage(cause))
      })
  }

  function disconnect(connection: BankConnection): void {
    const name = connection.institution?.name ?? connection.provider
    if (!window.confirm(t('profile.accounts.connection.disconnectConfirm', { name }))) return
    setBusyId(connection.id)
    void api
      .revokeBankConnection(connection.id)
      .then(() => {
        onRefresh()
      })
      .catch((cause: unknown) => {
        onError(getErrorMessage(cause))
      })
      .finally(() => {
        setBusyId(null)
      })
  }

  const connections = overview?.connections ?? []

  return (
    <Panel
      title={t('profile.accounts.connection.title')}
      description={t('profile.accounts.connection.description')}
      action={
        overview !== null && (
          <span className="inline-flex items-center gap-1.5 text-xs text-muted">
            <ShieldCheck className="h-4 w-4 text-info" aria-hidden="true" />
            {t(MODE_KEY[overview.mode])}
          </span>
        )
      }
    >
      {loading ? (
        <PanelSkeleton rows={2} />
      ) : error !== null ? (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      ) : overview !== null && !overview.enabled ? (
        <p className="alert-info">{t('profile.accounts.connection.notConfigured')}</p>
      ) : connections.length === 0 ? (
        <PanelMessage title={t('profile.accounts.connection.empty')} />
      ) : (
        <ul className="space-y-3">
          {connections.map((connection) => {
            const busy = busyId === connection.id
            const syncing = syncingId === connection.id
            const canSync = connection.status === 'connected' || connection.status === 'error'
            const canRenew = connection.status === 'expired' || connection.status === 'error'
            const canDisconnect = connection.status !== 'revoked'
            return (
              <li key={connection.id} className="rounded-xl border border-border bg-surface-muted/40 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary"
                    >
                      <Landmark className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-foreground">
                        {connection.institution?.name ?? connection.provider}
                      </p>
                      <p className="truncate text-xs text-subtle">
                        {t('profile.accounts.connection.provider')}: {connection.provider} ·{' '}
                        {t('profile.accounts.connection.accounts', { count: connection.accountCount })}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusBadge status={connection.status} />
                  </div>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs text-subtle">
                    {connection.lastSyncedAt !== null
                      ? t('profile.accounts.connection.lastSynced', {
                          date: formatDate(connection.lastSyncedAt),
                        })
                      : t('profile.accounts.connection.neverSynced')}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    {canSync && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={syncing || busy}
                        onClick={() => sync(connection)}
                      >
                        {syncing ? (
                          <>
                            <LoaderCircle className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            {t('profile.accounts.connection.syncing')}
                          </>
                        ) : (
                          <>
                            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                            {t('profile.accounts.connection.sync')}
                          </>
                        )}
                      </button>
                    )}
                    {canRenew && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={busy}
                        onClick={() => renew(connection)}
                      >
                        <Link className="h-3.5 w-3.5" aria-hidden="true" />
                        {t('profile.accounts.connection.renew')}
                      </button>
                    )}
                    {canDisconnect && (
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={busy}
                        onClick={() => disconnect(connection)}
                      >
                        <Unplug className="h-3.5 w-3.5" aria-hidden="true" />
                        {t('profile.accounts.connection.disconnect')}
                      </button>
                    )}
                  </div>
                </div>

                {connection.lastError !== null && connection.status !== 'connected' && (
                  <p className="mt-2 text-xs text-danger">{connection.lastError}</p>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Panel>
  )
}

function StatusBadge({ status }: { status: ConnectionStatus }) {
  const { t } = useTranslation()
  const classes =
    status === 'connected'
      ? 'badge-success'
      : status === 'expired' || status === 'error'
        ? 'bg-danger/15 text-danger'
        : 'badge-neutral'
  return <span className={`badge ${classes}`}>{t(`profile.accounts.connection.status.${status}`)}</span>
}
