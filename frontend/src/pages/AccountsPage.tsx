// Account management page.
//
// Everything the signed-in user holds lives here: manually created accounts,
// accounts synchronised from a bank and imported accounts, plus the bank
// connections themselves. Amounts of different currencies are never added up;
// each currency keeps its own group (see groupBalances).
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { Landmark, Plus, Upload, X } from 'lucide-react'
import { api, getErrorMessage } from '../lib/api'
import type { Account, BankingOverview } from '../lib/api'
import { formatAmount } from '../lib/format'
import { groupBalances } from '../components/dashboard/helpers'
import { Panel, PanelSkeleton } from '../components/dashboard/Panel'
import { SectionNav } from '../components/navigation/SectionNav'
import { AccountRow } from '../components/accounts/AccountRow'
import { AddAccountDialog } from '../components/accounts/AddAccountDialog'
import { BankConnectionsPanel } from '../components/accounts/BankConnectionsPanel'

// Maps the callback outcome the backend puts in the URL to a notice key.
const CALLBACK_NOTICES: Record<string, string> = {
  connected: 'profile.accounts.notice.connected',
  sync_failed: 'profile.accounts.notice.syncFailed',
  cancelled: 'profile.accounts.notice.cancelled',
  error: 'profile.accounts.notice.error',
}

export function AccountsPage() {
  const { t } = useTranslation()
  const [searchParams, setSearchParams] = useSearchParams()
  const [accounts, setAccounts] = useState<Account[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [banking, setBanking] = useState<BankingOverview | null>(null)
  const [bankingLoading, setBankingLoading] = useState(true)
  const [bankingError, setBankingError] = useState<string | null>(null)
  const [dialogOpen, setDialogOpen] = useState(false)

  const loadAccounts = useCallback((): Promise<void> => {
    return api
      .listAccounts()
      .then((result) => {
        setAccounts(result.accounts)
        setError(null)
      })
      .catch((cause: unknown) => {
        setError(getErrorMessage(cause))
      })
      .finally(() => {
        setLoading(false)
      })
  }, [])

  const loadBanking = useCallback((): Promise<void> => {
    return api
      .getBankingOverview()
      .then((result) => {
        setBanking(result.overview)
        setBankingError(null)
      })
      .catch((cause: unknown) => {
        setBankingError(getErrorMessage(cause))
      })
      .finally(() => {
        setBankingLoading(false)
      })
  }, [])

  useEffect(() => {
    void loadAccounts()
    void loadBanking()
  }, [loadAccounts, loadBanking])

  const reload = useCallback((): void => {
    void loadAccounts()
    void loadBanking()
  }, [loadAccounts, loadBanking])

  // The notice is derived from the URL the provider callback redirected to, so
  // it survives the full page navigation and disappears when dismissed.
  const noticeParam = searchParams.get('banking')
  const noticeKey = noticeParam !== null ? CALLBACK_NOTICES[noticeParam] : undefined
  function dismissNotice(): void {
    setSearchParams({}, { replace: true })
  }

  const activeAccounts = accounts.filter((account) => !account.archived)
  const archivedAccounts = accounts.filter((account) => account.archived)
  const groups = groupBalances(activeAccounts)
  const primary = groups[0]

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {t('profile.accounts.title')}
          </h1>
          <p className="mt-1.5 text-sm text-muted">{t('profile.accounts.subtitle')}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <SectionNav links={[{ to: '/import', labelKey: 'app.sections.import', icon: Upload }]} />
          <button type="button" className="btn btn-primary" onClick={() => setDialogOpen(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('profile.accounts.addAccount')}
          </button>
        </div>
      </header>

      {noticeKey !== undefined && (
        <div
          className={`flex items-start justify-between gap-3 ${
            noticeParam === 'connected' ? 'alert-success' : noticeParam === 'error' || noticeParam === 'sync_failed' ? 'alert-danger' : 'alert-info'
          }`}
          role="status"
        >
          <span>{t(noticeKey)}</span>
          <button
            type="button"
            className="shrink-0 opacity-70 transition-opacity hover:opacity-100"
            aria-label={t('profile.accounts.notice.dismiss')}
            onClick={dismissNotice}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {error !== null && (
        <p className="alert-danger" role="alert">
          {error}
        </p>
      )}

      <section className="card overflow-hidden" aria-label={t('profile.accounts.totalBalance')}>
        <div className="relative p-6">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-0 h-48 w-72 rounded-full bg-primary/20 blur-3xl"
          />
          <p className="relative text-xs font-medium uppercase tracking-wide text-subtle">
            {t('profile.accounts.totalBalance')}
          </p>
          {primary === undefined ? (
            <p className="relative mt-3 text-base text-muted">{t('profile.accounts.empty')}</p>
          ) : (
            <>
              <p className="tabular relative mt-3 text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
                {formatAmount(primary.total, primary.currency)}
              </p>
              <p className="relative mt-2 text-sm text-muted">
                {t('profile.accounts.acrossAccounts', { count: primary.accounts })}
              </p>
            </>
          )}

          {groups.length > 1 && (
            <div className="relative mt-5">
              <p className="text-xs font-medium uppercase tracking-wide text-subtle">
                {t('profile.accounts.otherBalances')}
              </p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {groups.slice(1).map((group) => (
                  <li
                    key={group.currency}
                    className="tabular rounded-full border border-border bg-surface-muted px-3 py-1 text-xs text-muted"
                  >
                    {group.currency} {formatAmount(group.total, group.currency)}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-subtle">{t('profile.accounts.mixedCurrency')}</p>
            </div>
          )}
        </div>
      </section>

      <Panel title={t('profile.accounts.sectionActive')}>
        {loading ? (
          <PanelSkeleton rows={3} />
        ) : activeAccounts.length === 0 ? (
          <div className="py-10 text-center">
            <span
              aria-hidden="true"
              className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-primary/15 text-primary"
            >
              <Landmark className="h-6 w-6" />
            </span>
            <p className="mx-auto mt-4 max-w-sm text-sm text-muted">
              {t('profile.accounts.empty')}
            </p>
            <button type="button" className="btn btn-primary mt-4" onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              {t('profile.accounts.addAccount')}
            </button>
          </div>
        ) : (
          <ul className="space-y-2.5">
            {activeAccounts.map((account) => (
              <AccountRow
                key={account.id}
                account={account}
                onChanged={reload}
                onError={setError}
              />
            ))}
          </ul>
        )}
      </Panel>

      {archivedAccounts.length > 0 && (
        <Panel title={t('profile.accounts.sectionArchived')}>
          <ul className="space-y-2.5">
            {archivedAccounts.map((account) => (
              <AccountRow
                key={account.id}
                account={account}
                onChanged={reload}
                onError={setError}
              />
            ))}
          </ul>
        </Panel>
      )}

      <BankConnectionsPanel
        overview={banking}
        loading={bankingLoading}
        error={bankingError}
        onRefresh={reload}
        onError={setError}
      />

      {dialogOpen && (
        <AddAccountDialog onClose={() => setDialogOpen(false)} onCreated={reload} />
      )}
    </div>
  )
}
