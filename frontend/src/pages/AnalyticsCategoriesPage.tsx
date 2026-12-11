// Categories: where the expenses of the selected period went.
//
// The list is the full expense breakdown the aggregation returns — the dashboard
// only shows its top categories, this page shows all of them with their share.
import { useTranslation } from 'react-i18next'
import { AnalyticsLayout } from '../components/analytics/AnalyticsLayout'
import { StatTile } from '../components/analytics/StatTile'
import { useAnalytics } from '../components/analytics/useAnalytics'
import { Panel, PanelError, PanelMessage, PanelSkeleton } from '../components/dashboard/Panel'
import { formatShare } from '../components/dashboard/helpers'
import type { DashboardCategory } from '../lib/api'
import { formatAmount } from '../lib/format'

export function AnalyticsCategoriesPage() {
  const { t } = useTranslation()
  const state = useAnalytics()
  const summary = state.summary.data
  const categories = summary?.categories ?? []
  const currency = summary?.currency ?? 'EUR'
  const total = categories.reduce((sum, entry) => sum + Number(entry.total), 0)
  const loading = state.summary.status === 'loading'

  return (
    <AnalyticsLayout
      title={t('app.analytics.categories.title')}
      subtitle={t('app.analytics.categories.subtitle')}
      state={state}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <StatTile
          label={t('app.analytics.categories.totalExpenses')}
          value={summary === null ? '—' : formatAmount(summary.totals.expenses, currency)}
          tone="expense"
          loading={loading}
        />
        <StatTile
          label={t('app.analytics.categories.countLabel')}
          value={t('app.analytics.categories.countValue', { count: categories.length })}
          loading={loading}
        />
      </div>

      <Panel
        title={t('app.analytics.categories.breakdownTitle')}
        description={t('app.analytics.categories.breakdownDescription')}
      >
        {state.summary.status === 'loading' ? (
          <PanelSkeleton rows={6} />
        ) : state.summary.status === 'error' ? (
          <PanelError
            message={t('app.dashboard.error.summary')}
            retryLabel={t('app.dashboard.error.retry')}
            onRetry={state.retry}
          />
        ) : categories.length === 0 ? (
          <PanelMessage title={t('app.dashboard.insights.empty')} />
        ) : (
          <CategoryBreakdown categories={categories} total={total} currency={currency} />
        )}
      </Panel>
    </AnalyticsLayout>
  )
}

// The full expense breakdown, largest category first, each with its share of the
// period's expenses.
function CategoryBreakdown({
  categories,
  total,
  currency,
}: {
  categories: DashboardCategory[]
  total: number
  currency: string
}) {
  const { t } = useTranslation()

  return (
    <ul className="space-y-4">
      {categories.map((entry) => {
        const label =
          entry.category.trim().length === 0
            ? t('app.dashboard.insights.uncategorized')
            : entry.category
        const share = formatShare(Number(entry.total), total)
        return (
          <li key={entry.category}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="truncate text-sm text-foreground">{label}</span>
              <span className="tabular shrink-0 text-sm font-medium text-foreground">
                {formatAmount(entry.total, currency)}
              </span>
            </div>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-muted">
              <span
                className="block h-full rounded-full bg-gradient-to-r from-primary to-secondary"
                style={{ width: share }}
              />
            </div>
            <p className="mt-1 text-xs text-subtle">
              {t('app.dashboard.insights.share', { percent: share })} ·{' '}
              {t('app.dashboard.insights.bookings', { count: entry.count })}
            </p>
          </li>
        )
      })}
    </ul>
  )
}
