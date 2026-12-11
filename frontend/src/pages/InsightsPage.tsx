// Insights: the analytical view over the selected period.
//
// The page works entirely from the same aggregation the dashboard uses, so it
// never shows more than the user actually booked. The period can be widened
// here (up to two years) and every block keeps its own loading, empty and error
// state.
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { api, getErrorMessage } from '../lib/api'
import type { Account, DashboardSummary } from '../lib/api'
import { FinancialChart } from '../components/dashboard/FinancialChart'
import { FinancialInsights } from '../components/dashboard/FinancialInsights'
import { BalanceChart } from '../components/dashboard/BalanceChart'
import { RecurringPayments } from '../components/dashboard/RecurringPayments'
import { MonthlyTable } from '../components/dashboard/MonthlyTable'
import { Panel, PanelError, PanelMessage, PanelSkeleton } from '../components/dashboard/Panel'
import { groupBalances, loadingState } from '../components/dashboard/helpers'
import type { Loadable } from '../components/dashboard/helpers'

// The periods the aggregation accepts without becoming expensive.
const PERIODS = [6, 12, 24] as const
const DEFAULT_MONTHS = 12

export function InsightsPage() {
  const { t } = useTranslation()
  const [months, setMonths] = useState(DEFAULT_MONTHS)
  const [accounts, setAccounts] = useState<Loadable<Account[]>>(loadingState)
  const [summary, setSummary] = useState<Loadable<DashboardSummary>>(loadingState)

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

  useEffect(() => {
    void loadAccounts()
    void loadSummary(DEFAULT_MONTHS)
  }, [loadAccounts, loadSummary])

  function changePeriod(next: number): void {
    if (next === months) return
    setMonths(next)
    setSummary(loadingState())
    void loadSummary(next)
  }

  function retry(): void {
    setSummary(loadingState())
    void loadSummary(months)
  }

  const accountList = accounts.data ?? []
  const primaryCurrency = groupBalances(accountList.filter((account) => !account.archived))[0]?.currency ?? 'EUR'
  const monthly = summary.data?.monthly ?? []
  const hasBookings = monthly.some(
    (month) => Number(month.income) !== 0 || Number(month.expenses) !== 0,
  )

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {t('app.insights.title')}
          </h1>
          <p className="mt-1.5 text-sm text-muted">{t('app.insights.subtitle')}</p>
        </div>
        {accountList.length > 0 && (
          <div className="shrink-0">
            <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-subtle">
              {t('app.insights.periodLabel')}
            </span>
            <div className="segmented" role="group" aria-label={t('app.insights.periodLabel')}>
              {PERIODS.map((value) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={months === value}
                  onClick={() => changePeriod(value)}
                  className={`segmented-item${months === value ? ' segmented-item-active' : ''}`}
                >
                  {t('app.insights.periodMonths', { count: value })}
                </button>
              ))}
            </div>
          </div>
        )}
      </header>

      {accounts.status === 'ready' && accountList.length === 0 ? (
        <Panel title={t('app.insights.title')}>
          <PanelMessage title={t('app.insights.noAccounts')} hint={t('app.insights.noAccountsHint')} />
          <div className="mt-2 text-center">
            <Link to="/accounts" className="btn btn-primary btn-sm">
              {t('app.insights.addAccount')}
            </Link>
          </div>
        </Panel>
      ) : (
        <>
          <div className="grid items-start gap-6 xl:grid-cols-3">
            <FinancialChart
              months={monthly}
              currency={primaryCurrency}
              status={summary.status}
              onRetry={retry}
              className="xl:col-span-2"
            />
            <FinancialInsights
              categories={summary.data?.categories ?? []}
              totals={summary.data?.totals ?? null}
              currency={primaryCurrency}
              status={summary.status}
              onRetry={retry}
              className="xl:col-span-1"
            />
          </div>

          <div className="grid items-start gap-6 xl:grid-cols-3">
            <BalanceChart
              balance={summary.data?.balance ?? []}
              currency={primaryCurrency}
              status={summary.status}
              onRetry={retry}
              className="xl:col-span-2"
            />
            <RecurringPayments
              payments={summary.data?.recurring ?? []}
              currency={primaryCurrency}
              status={summary.status}
              onRetry={retry}
              className="xl:col-span-1"
            />
          </div>

          <Panel
            title={t('app.insights.table.title')}
            description={t('app.insights.table.description')}
          >
            {summary.status === 'loading' ? (
              <PanelSkeleton rows={5} />
            ) : summary.status === 'error' ? (
              <PanelError
                message={t('app.dashboard.error.summary')}
                retryLabel={t('app.dashboard.error.retry')}
                onRetry={retry}
              />
            ) : !hasBookings ? (
              <PanelMessage
                title={t('app.dashboard.chart.emptyTitle')}
                hint={t('app.dashboard.chart.emptyHint')}
              />
            ) : (
              <MonthlyTable months={monthly} currency={primaryCurrency} />
            )}
          </Panel>
        </>
      )}
    </div>
  )
}
