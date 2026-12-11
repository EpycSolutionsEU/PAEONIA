// Financial development: how the total balance moved over the period.
//
// The balance series is rebuilt on the backend from the opening balances plus
// the bookings, so the line never shows a value that was not actually there.
import { useTranslation } from 'react-i18next'
import { AnalyticsLayout } from '../components/analytics/AnalyticsLayout'
import { useAnalytics } from '../components/analytics/useAnalytics'
import { BalanceChart } from '../components/dashboard/BalanceChart'
import { MonthlyTable } from '../components/dashboard/MonthlyTable'
import { Panel, PanelError, PanelMessage, PanelSkeleton } from '../components/dashboard/Panel'

export function AnalyticsDevelopmentPage() {
  const { t } = useTranslation()
  const state = useAnalytics()
  const summary = state.summary.data
  const monthly = summary?.monthly ?? []
  const currency = summary?.currency ?? 'EUR'
  const hasBookings = monthly.some(
    (month) => Number(month.income) !== 0 || Number(month.expenses) !== 0,
  )

  return (
    <AnalyticsLayout
      title={t('app.analytics.development.title')}
      subtitle={t('app.analytics.development.subtitle')}
      state={state}
    >
      <BalanceChart
        balance={summary?.balance ?? []}
        currency={currency}
        status={state.summary.status}
        onRetry={state.retry}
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
