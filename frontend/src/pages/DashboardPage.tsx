// Personal finance command center.
//
// The page brings the whole financial situation together: the aggregated
// balance and period figures, the development over time, the accounts, the
// latest bookings and the expense insights. Each source is loaded on its own so
// a failing aggregation never blanks the parts that did load.
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { api, getErrorMessage } from '../lib/api'
import type { Account, DashboardSummary, Transaction } from '../lib/api'
import { useSession } from '../session/SessionContext'
import { AccountsOverview } from '../components/dashboard/AccountsOverview'
import { DashboardEmptyState } from '../components/dashboard/DashboardEmptyState'
import { DashboardHeader } from '../components/dashboard/DashboardHeader'
import { DashboardLoadingState } from '../components/dashboard/DashboardLoadingState'
import { FinancialChart } from '../components/dashboard/FinancialChart'
import { FinancialInsights } from '../components/dashboard/FinancialInsights'
import { FinancialOverview } from '../components/dashboard/FinancialOverview'
import { Panel, PanelError } from '../components/dashboard/Panel'
import { QuickActions } from '../components/dashboard/QuickActions'
import { RecentTransactions } from '../components/dashboard/RecentTransactions'
import { groupBalances, loadingState } from '../components/dashboard/helpers'
import type { Loadable } from '../components/dashboard/helpers'

const DEFAULT_MONTHS = 6
const RECENT_LIMIT = 8

export function DashboardPage() {
  const { t } = useTranslation()
  const { user } = useSession()

  const [months, setMonths] = useState(DEFAULT_MONTHS)
  const [accounts, setAccounts] = useState<Loadable<Account[]>>(loadingState)
  const [summary, setSummary] = useState<Loadable<DashboardSummary>>(loadingState)
  const [transactions, setTransactions] = useState<Loadable<Transaction[]>>(loadingState)

  const loadAccounts = useCallback((): Promise<void> => {
    return api
      .listAccounts()
      .then((result) => {
        setAccounts({ status: 'ready', data: result.accounts, error: null })
      })
      .catch((cause: unknown) => {
        setAccounts({ status: 'error', data: null, error: getErrorMessage(cause) })
      })
  }, [])

  const loadSummary = useCallback((monthCount: number): Promise<void> => {
    return api
      .getDashboard(monthCount)
      .then((result) => {
        setSummary({ status: 'ready', data: result.summary, error: null })
      })
      .catch((cause: unknown) => {
        setSummary({ status: 'error', data: null, error: getErrorMessage(cause) })
      })
  }, [])

  const loadTransactions = useCallback((): Promise<void> => {
    return api
      .listTransactions({ limit: RECENT_LIMIT })
      .then((result) => {
        setTransactions({ status: 'ready', data: result.transactions, error: null })
      })
      .catch((cause: unknown) => {
        setTransactions({ status: 'error', data: null, error: getErrorMessage(cause) })
      })
  }, [])

  useEffect(() => {
    void loadAccounts()
    void loadSummary(DEFAULT_MONTHS)
    void loadTransactions()
  }, [loadAccounts, loadSummary, loadTransactions])

  function reloadAll(): void {
    setAccounts(loadingState())
    setSummary(loadingState())
    setTransactions(loadingState())
    void loadAccounts()
    void loadSummary(months)
    void loadTransactions()
  }

  function reloadSummary(): void {
    setSummary(loadingState())
    void loadSummary(months)
  }

  function changePeriod(next: number): void {
    if (next === months) return
    setMonths(next)
    setSummary(loadingState())
    void loadSummary(next)
  }

  const accountList = accounts.data ?? []
  const activeAccounts = accountList.filter((account) => !account.archived)
  const balanceGroups = groupBalances(activeAccounts)
  const primaryCurrency = balanceGroups[0]?.currency ?? 'EUR'
  // The period figures are reported in the currency the backend picked; the
  // accounts-based currency is only the fallback while the summary is loading.
  const summaryCurrency = summary.data?.currency ?? primaryCurrency
  const accountsById = new Map(accountList.map((account) => [account.id, account]))
  const name = user?.displayName ?? user?.email ?? ''

  // The very first load has nothing to show yet, so it gets the full skeleton.
  if (accounts.status === 'loading') {
    return <DashboardLoadingState />
  }

  // Without the accounts nothing else on the page can be trusted; offer a retry.
  if (accounts.status === 'error') {
    return (
      <div className="space-y-6">
        <DashboardHeader
          name={name}
          period={months}
          onPeriodChange={changePeriod}
          hasAccounts={false}
        />
        <Panel title={t('app.dashboard.title')}>
          <PanelError
            message={accounts.error ?? t('app.dashboard.error.title')}
            retryLabel={t('app.dashboard.error.retry')}
            onRetry={reloadAll}
          />
        </Panel>
      </div>
    )
  }

  // No accounts yet: a guided start instead of an empty screen.
  if (accountList.length === 0) {
    return (
      <div className="space-y-6">
        <DashboardHeader
          name={name}
          period={months}
          onPeriodChange={changePeriod}
          hasAccounts={false}
        />
        <DashboardEmptyState />
        <QuickActions />
        <div className="grid items-start gap-6 xl:grid-cols-3">
          <AccountsOverview
            accounts={accountList}
            status={accounts.status}
            onRetry={reloadAll}
            className="xl:col-span-1"
          />
          <RecentTransactions
            transactions={transactions.data ?? []}
            accountsById={accountsById}
            fallbackCurrency={primaryCurrency}
            status={transactions.status}
            onRetry={reloadAll}
            className="xl:col-span-2"
          />
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <DashboardHeader
        name={name}
        period={months}
        onPeriodChange={changePeriod}
        hasAccounts
      />
      <FinancialOverview
        accounts={activeAccounts}
        totals={summary.data?.totals ?? null}
        balance={summary.data?.balance ?? []}
        currency={summaryCurrency}
        months={months}
        status={summary.status}
        onRetry={reloadSummary}
      />
      <QuickActions />
      <div className="grid items-start gap-6 xl:grid-cols-3">
        <FinancialChart
          months={summary.data?.monthly ?? []}
          currency={summaryCurrency}
          status={summary.status}
          onRetry={reloadSummary}
          className="xl:col-span-2"
        />
        <FinancialInsights
          categories={summary.data?.categories ?? []}
          totals={summary.data?.totals ?? null}
          currency={summaryCurrency}
          status={summary.status}
          onRetry={reloadSummary}
          maxCategories={6}
          action={
            <Link to="/insights" className="btn btn-ghost btn-sm">
              {t('app.dashboard.insights.viewAll')}
            </Link>
          }
          className="xl:col-span-1"
        />
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-3">
        <RecentTransactions
          transactions={transactions.data ?? []}
          accountsById={accountsById}
          fallbackCurrency={primaryCurrency}
          status={transactions.status}
          onRetry={reloadAll}
          className="xl:col-span-2"
        />
        <AccountsOverview
          accounts={accountList}
          status={accounts.status}
          onRetry={reloadAll}
          className="xl:col-span-1"
        />
      </div>
    </div>
  )
}
