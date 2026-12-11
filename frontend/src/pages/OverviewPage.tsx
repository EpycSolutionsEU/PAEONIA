// Overview: the whole financial situation on a single page.
//
// It reuses the same deterministic aggregation the dashboard and the analytics
// pages use — the difference is only that it brings every block together in one
// place, over a selectable period. Nothing is estimated and nothing is invented.
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { AnalyticsLayout } from '../components/analytics/AnalyticsLayout'
import { useAnalytics } from '../components/analytics/useAnalytics'
import { AccountsOverview } from '../components/dashboard/AccountsOverview'
import { FinancialInsights } from '../components/dashboard/FinancialInsights'
import { FinancialOverview } from '../components/dashboard/FinancialOverview'
import { RecurringPayments } from '../components/dashboard/RecurringPayments'

// The overview stays a summary: only the largest categories are shown here, and
// the full breakdown stays one click away on the categories page.
const TOP_CATEGORIES = 6

export function OverviewPage() {
  const { t } = useTranslation()
  const state = useAnalytics()
  const summary = state.summary.data
  const accounts = state.accounts.data ?? []
  const currency = summary?.currency ?? 'EUR'
  const status = state.summary.status

  return (
    <AnalyticsLayout
      title={t('app.overview.title')}
      subtitle={t('app.overview.subtitle')}
      state={state}
    >
      <FinancialOverview
        accounts={accounts}
        totals={summary?.totals ?? null}
        balance={summary?.balance ?? []}
        currency={currency}
        months={state.months}
        status={status}
        onRetry={state.retry}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <AccountsOverview
          accounts={accounts}
          status={state.accounts.status}
          onRetry={state.retryAccounts}
        />
        <RecurringPayments
          payments={summary?.recurring ?? []}
          currency={currency}
          status={status}
          onRetry={state.retry}
        />
      </div>

      <FinancialInsights
        categories={summary?.categories ?? []}
        totals={summary?.totals ?? null}
        currency={currency}
        status={status}
        onRetry={state.retry}
        maxCategories={TOP_CATEGORIES}
        action={
          <Link to="/analytics/categories" className="btn btn-secondary btn-sm">
            {t('app.overview.allCategories')}
          </Link>
        }
      />
    </AnalyticsLayout>
  )
}
