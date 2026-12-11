// Cash flow: income, expenses and net movement over the selected period.
//
// The figures are the same deterministic aggregation the dashboard uses; this
// page gives them room and adds the month-by-month table. Nothing is estimated.
import { useTranslation } from 'react-i18next'
import { AnalyticsLayout } from '../components/analytics/AnalyticsLayout'
import { StatTile } from '../components/analytics/StatTile'
import { useAnalytics } from '../components/analytics/useAnalytics'
import { FinancialChart } from '../components/dashboard/FinancialChart'
import { MonthlyTable } from '../components/dashboard/MonthlyTable'
import { Panel, PanelError, PanelMessage, PanelSkeleton } from '../components/dashboard/Panel'
import { formatAmount } from '../lib/format'

export function AnalyticsCashflowPage() {
  const { t } = useTranslation()
  const state = useAnalytics()
  const summary = state.summary.data
  const totals = summary?.totals ?? null
  const monthly = summary?.monthly ?? []
  const currency = summary?.currency ?? 'EUR'
  const loading = state.summary.status === 'loading'
  const hasBookings = monthly.some(
    (month) => Number(month.income) !== 0 || Number(month.expenses) !== 0,
  )

  return (
    <AnalyticsLayout
      title={t('app.analytics.cashflow.title')}
      subtitle={t('app.analytics.cashflow.subtitle')}
      state={state}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label={t('app.analytics.cashflow.income')}
          value={totals === null ? '—' : formatAmount(totals.income, currency)}
          tone="income"
          loading={loading}
        />
        <StatTile
          label={t('app.analytics.cashflow.expenses')}
          value={totals === null ? '—' : formatAmount(totals.expenses, currency)}
          tone="expense"
          loading={loading}
        />
        <StatTile
          label={t('app.analytics.cashflow.net')}
          value={totals === null ? '—' : formatAmount(totals.net, currency)}
          tone={Number(totals?.net ?? 0) < 0 ? 'expense' : 'income'}
          loading={loading}
        />
      </div>

      <FinancialChart
        months={monthly}
        currency={currency}
        status={state.summary.status}
        onRetry={state.retry}
        title={t('app.analytics.cashflow.chartTitle')}
        description={t('app.analytics.cashflow.chartDescription')}
      />

      <Panel title={t('app.insights.table.title')} description={t('app.insights.table.description')}>
        {state.summary.status === 'loading' ? (
          <PanelSkeleton rows={5} />
        ) : state.summary.status === 'error' ? (
          <PanelError
            message={t('app.dashboard.error.summary')}
            retryLabel={t('app.dashboard.error.retry')}
            onRetry={state.retry}
          />
        ) : !hasBookings ? (
          <PanelMessage
            title={t('app.dashboard.chart.emptyTitle')}
            hint={t('app.dashboard.chart.emptyHint')}
          />
        ) : (
          <MonthlyTable months={monthly} currency={currency} />
        )}
      </Panel>
    </AnalyticsLayout>
  )
}
