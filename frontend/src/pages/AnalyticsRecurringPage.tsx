// Recurring payments: the payees that repeat with a stable amount.
//
// The detection is deterministic and lives on the backend; this page shows the
// full, untrimmed list over the selected period instead of the dashboard's
// compact excerpt. An empty list is a real result and is shown as such.
import { useTranslation } from 'react-i18next'
import { AnalyticsLayout } from '../components/analytics/AnalyticsLayout'
import { StatTile } from '../components/analytics/StatTile'
import { useAnalytics } from '../components/analytics/useAnalytics'
import { RecurringPayments } from '../components/dashboard/RecurringPayments'

export function AnalyticsRecurringPage() {
  const { t } = useTranslation()
  const state = useAnalytics()
  const summary = state.summary.data
  const payments = summary?.recurring ?? []
  const currency = summary?.currency ?? 'EUR'
  const loading = state.summary.status === 'loading'
  const expenseCount = payments.filter((payment) => payment.direction === 'expense').length
  const incomeCount = payments.filter((payment) => payment.direction === 'income').length

  return (
    <AnalyticsLayout
      title={t('app.analytics.recurring.title')}
      subtitle={t('app.analytics.recurring.subtitle')}
      state={state}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <StatTile
          label={t('app.analytics.recurring.expensesLabel')}
          value={t('app.analytics.recurring.countValue', { count: expenseCount })}
          loading={loading}
        />
        <StatTile
          label={t('app.analytics.recurring.incomeLabel')}
          value={t('app.analytics.recurring.countValue', { count: incomeCount })}
          loading={loading}
        />
      </div>

      <RecurringPayments
        payments={payments}
        currency={currency}
        status={state.summary.status}
        onRetry={state.retry}
      />
    </AnalyticsLayout>
  )
}
