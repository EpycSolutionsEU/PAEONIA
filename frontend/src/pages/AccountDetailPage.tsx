// Single-account drill-down: identity, balance and the most recent bookings.
//
// The page is opened from an account row and reads through the same endpoints
// the list uses, so every figure here matches the account it was opened from.
// It never invents data: what the account does not carry simply stays hidden.
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Receipt } from 'lucide-react'
import { api, getErrorMessage } from '../lib/api'
import type { Account, Transaction } from '../lib/api'
import { formatAmount, formatDate } from '../lib/format'
import { Panel, PanelError, PanelMessage, PanelSkeleton } from '../components/dashboard/Panel'
import { TransactionItem } from '../components/dashboard/TransactionItem'
import { loadingState } from '../components/dashboard/helpers'
import type { Loadable } from '../components/dashboard/helpers'
import { AccountBadges, TYPE_ICONS } from '../components/accounts/AccountRow'

// How many bookings the drill-down previews before linking to the full list.
const RECENT_LIMIT = 10

export function AccountDetailPage() {
  const { t } = useTranslation()
  const { id = '' } = useParams()
  const [account, setAccount] = useState<Loadable<Account>>(loadingState)
  const [bookings, setBookings] = useState<Loadable<Transaction[]>>(loadingState)

  const loadAccount = useCallback((): Promise<void> => {
    return api
      .getAccount(id)
      .then((result) => {
        setAccount({ status: 'ready', data: result.account, error: null })
      })
      .catch((cause: unknown) => {
        setAccount({ status: 'error', data: null, error: getErrorMessage(cause) })
      })
  }, [id])

  const loadBookings = useCallback((): Promise<void> => {
    return api
      .listTransactions({ accountId: id, limit: RECENT_LIMIT })
      .then((result) => {
        setBookings({ status: 'ready', data: result.transactions, error: null })
      })
      .catch((cause: unknown) => {
        setBookings({ status: 'error', data: null, error: getErrorMessage(cause) })
      })
  }, [id])

  useEffect(() => {
    void loadAccount()
    void loadBookings()
  }, [loadAccount, loadBookings])

  const value = account.data
  const Icon = value ? TYPE_ICONS[value.type] : undefined
  const subtitle =
    value === null
      ? ''
      : [t(`profile.accountTypes.${value.type}`), value.institutionName, value.iban]
          .filter((part): part is string => part !== null && part.length > 0)
          .join(' · ')

  return (
    <div className="space-y-6">
      <Link to="/accounts" className="btn btn-ghost btn-sm -ml-2">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t('profile.accounts.detail.back')}
      </Link>

      <header className="flex flex-wrap items-center gap-4">
        {Icon !== undefined && (
          <span
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary"
          >
            <Icon className="h-6 w-6" />
          </span>
        )}
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {value?.name ?? t('profile.accounts.detail.title')}
          </h1>
          {value !== null && <p className="mt-1.5 text-sm text-muted">{subtitle}</p>}
        </div>
      </header>

      {account.status === 'error' ? (
        <Panel title={t('profile.accounts.detail.title')}>
          <PanelMessage
            title={t('profile.accounts.detail.notFound')}
            hint={t('profile.accounts.detail.notFoundHint')}
          />
          <div className="mt-2 text-center">
            <Link to="/accounts" className="btn btn-secondary btn-sm">
              {t('profile.accounts.detail.back')}
            </Link>
          </div>
        </Panel>
      ) : account.status === 'loading' ? (
        <Panel title={t('profile.accounts.detail.title')}>
          <PanelSkeleton rows={2} />
        </Panel>
      ) : value !== null ? (
        <>
          <section className="card overflow-hidden" aria-label={t('profile.accounts.balance')}>
            <div className="relative p-6">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 left-0 h-48 w-72 rounded-full bg-primary/20 blur-3xl"
              />
              <div className="relative flex flex-wrap items-end justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium uppercase tracking-wide text-subtle">
                    {t('profile.accounts.balance')}
                  </p>
                  <p className="tabular mt-3 text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
                    {formatAmount(value.balance, value.currency)}
                  </p>
                  {value.availableBalance !== null && (
                    <p className="tabular mt-2 text-sm text-muted">
                      {t('profile.accounts.availableBalance')}{' '}
                      {formatAmount(value.availableBalance, value.currency)}
                    </p>
                  )}
                </div>
                <AccountBadges account={value} />
              </div>
            </div>
          </section>

          <Panel title={t('profile.accounts.detail.facts')}>
            <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
              <Fact label={t('profile.accounts.currency')} value={value.currency} />
              <Fact
                label={t('profile.accounts.openingBalance')}
                value={formatAmount(value.openingBalance, value.currency)}
                tabular
              />
              {value.institutionName !== null && (
                <Fact label={t('profile.accounts.institution')} value={value.institutionName} />
              )}
              {value.iban !== null && <Fact label={t('profile.accounts.iban')} value={value.iban} />}
              {value.description !== null && (
                <Fact label={t('profile.accounts.description')} value={value.description} />
              )}
              <Fact
                label={t('profile.accounts.detail.created')}
                value={formatDate(value.createdAt)}
              />
            </dl>
          </Panel>

          <Panel
            title={t('profile.accounts.detail.recent')}
            description={t('profile.accounts.detail.recentDescription')}
            action={
              <Link
                to={`/transactions?accountId=${encodeURIComponent(value.id)}`}
                className="btn btn-ghost btn-sm"
              >
                <Receipt className="h-4 w-4" aria-hidden="true" />
                {t('profile.accounts.detail.viewAll')}
              </Link>
            }
          >
            {bookings.status === 'loading' ? (
              <PanelSkeleton rows={4} />
            ) : bookings.status === 'error' ? (
              <PanelError
                message={bookings.error ?? t('app.dashboard.error.summary')}
                retryLabel={t('app.dashboard.error.retry')}
                onRetry={() => void loadBookings()}
              />
            ) : (bookings.data ?? []).length === 0 ? (
              <PanelMessage title={t('profile.accounts.detail.emptyTransactions')} />
            ) : (
              <ul className="divide-y divide-border">
                {(bookings.data ?? []).map((transaction) => (
                  <TransactionItem
                    key={transaction.id}
                    transaction={transaction}
                    currency={value.currency}
                  />
                ))}
              </ul>
            )}
          </Panel>
        </>
      ) : null}
    </div>
  )
}

// One labelled figure of the account master data.
function Fact({
  label,
  value,
  tabular = false,
}: {
  label: string
  value: string
  tabular?: boolean
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium uppercase tracking-wide text-subtle">{label}</dt>
      <dd className={`mt-1 truncate text-sm text-foreground${tabular ? ' tabular' : ''}`}>{value}</dd>
    </div>
  )
}
