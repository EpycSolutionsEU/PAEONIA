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
import type { Account, DashboardMonth, DashboardSummary } from '../lib/api'
import { formatAmount } from '../lib/format'
import { FinancialChart } from '../components/dashboard/FinancialChart'
import { FinancialInsights } from '../components/dashboard/FinancialInsights'
import { BalanceChart } from '../components/dashboard/BalanceChart'
import { RecurringPayments } from '../components/dashboard/RecurringPayments'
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

// Every month of the period with its income, expenses and net figure.
function MonthlyTable({ months, currency }: { months: DashboardMonth[]; currency: string }) {
  const { t, i18n } = useTranslation()

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[26rem] text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide text-subtle">
            <th scope="col" className="pb-2 font-medium">
              {t('app.insights.table.month')}
            </th>
            <th scope="col" className="pb-2 text-right font-medium">
              {t('app.insights.table.income')}
            </th>
            <th scope="col" className="pb-2 text-right font-medium">
              {t('app.insights.table.expenses')}
            </th>
            <th scope="col" className="pb-2 text-right font-medium">
              {t('app.insights.table.net')}
            </th>
          </tr>
        </thead>
        <tbody>
          {months.map((month) => (
            <tr key={month.month} className="border-t border-border">
              <th scope="row" className="py-2.5 text-left font-normal text-foreground">
                {monthLabel(month.month, i18n.language)}
              </th>
              <td className="tabular py-2.5 text-right text-success">
                {formatAmount(month.income, currency)}
              </td>
              <td className="tabular py-2.5 text-right text-danger">
                {formatAmount(month.expenses, currency)}
              </td>
              <td
                className={`tabular py-2.5 text-right ${Number(month.net) < 0 ? 'text-danger' : 'text-success'}`}
              >
                {formatAmount(month.net, currency)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function monthLabel(month: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(
    new Date(`${month}-01T00:00:00`),
  )
}
