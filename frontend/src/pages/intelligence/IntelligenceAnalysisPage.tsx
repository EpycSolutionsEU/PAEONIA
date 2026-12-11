// Analysis: the selected period next to the one immediately before it.
//
// The figures are the same deterministic aggregation the dashboard uses; this
// page adds the previous period and the share of every category. A change is
// only shown when there is a baseline to compare against, otherwise it reads as
// an em dash instead of a made-up percentage.
import { useTranslation } from 'react-i18next'
import { AnalyticsLayout } from '../../components/analytics/AnalyticsLayout'
import { StatTile } from '../../components/analytics/StatTile'
import { useIntelligenceReport } from '../../components/intelligence/useIntelligence'
import { MonthlyTable } from '../../components/dashboard/MonthlyTable'
import { Panel, PanelError, PanelMessage, PanelSkeleton } from '../../components/dashboard/Panel'
import { formatShare } from '../../components/dashboard/helpers'
import { api } from '../../lib/api'
import type { AnalysisCategory, DashboardTotals } from '../../lib/api'
import { formatAmount, formatPercent } from '../../lib/format'

export function IntelligenceAnalysisPage() {
  const { t } = useTranslation()
  const state = useIntelligenceReport((months) => api.getAnalysis(months).then((r) => r.report))
  const report = state.report.data
  const currency = report?.currency ?? 'EUR'
  const loading = state.report.status === 'loading'

  const metrics = report ?? null

  return (
    <AnalyticsLayout
      title={t('app.intelligence.analysis.title')}
      subtitle={t('app.intelligence.analysis.subtitle')}
      state={state}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label={t('app.intelligence.analysis.income')}
          value={metrics === null ? '—' : formatAmount(metrics.current.income, currency)}
          hint={changeHint(metrics?.change.income ?? null, t)}
          tone="income"
          loading={loading}
        />
        <StatTile
          label={t('app.intelligence.analysis.expenses')}
          value={metrics === null ? '—' : formatAmount(metrics.current.expenses, currency)}
          hint={changeHint(metrics?.change.expenses ?? null, t)}
          tone="expense"
          loading={loading}
        />
        <StatTile
          label={t('app.intelligence.analysis.net')}
          value={metrics === null ? '—' : formatAmount(metrics.current.net, currency)}
          hint={changeHint(metrics?.change.net ?? null, t)}
          tone={Number(metrics?.current.net ?? 0) < 0 ? 'expense' : 'income'}
          loading={loading}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <StatTile
          label={t('app.intelligence.analysis.savingsRate')}
          value={metrics === null ? '—' : formatPercent(metrics.savingsRate, 1)}
          hint={t('app.intelligence.analysis.savingsRateHint')}
          loading={loading}
        />
        <StatTile
          label={t('app.intelligence.analysis.averageNet')}
          value={metrics === null ? '—' : formatAmount(metrics.average.net, currency)}
          hint={t('app.intelligence.analysis.averageHint')}
          loading={loading}
        />
      </div>

      <Panel
        title={t('app.intelligence.analysis.comparisonTitle')}
        description={t('app.intelligence.analysis.comparisonDescription')}
      >
        {state.report.status === 'loading' ? (
          <PanelSkeleton rows={3} />
        ) : state.report.status === 'error' ? (
          <PanelError
            message={t('app.intelligence.analysis.error')}
            retryLabel={t('app.dashboard.error.retry')}
            onRetry={state.retry}
          />
        ) : metrics === null ? (
          <PanelMessage title={t('app.intelligence.analysis.emptyTitle')} />
        ) : (
          <ComparisonTable
            current={metrics.current}
            previous={metrics.previous}
            change={metrics.change}
            currency={currency}
          />
        )}
      </Panel>

      <Panel
        title={t('app.intelligence.analysis.categoriesTitle')}
        description={t('app.intelligence.analysis.categoriesDescription')}
      >
        {state.report.status === 'loading' ? (
          <PanelSkeleton rows={6} />
        ) : state.report.status === 'error' ? (
          <PanelError
            message={t('app.intelligence.analysis.error')}
            retryLabel={t('app.dashboard.error.retry')}
            onRetry={state.retry}
          />
        ) : (metrics?.categories.length ?? 0) === 0 ? (
          <PanelMessage title={t('app.dashboard.insights.empty')} />
        ) : (
          <CategoryComparison categories={metrics?.categories ?? []} currency={currency} />
        )}
      </Panel>

      <Panel title={t('app.insights.table.title')} description={t('app.insights.table.description')}>
        {state.report.status === 'loading' ? (
          <PanelSkeleton rows={5} />
        ) : state.report.status === 'error' ? (
          <PanelError
            message={t('app.intelligence.analysis.error')}
            retryLabel={t('app.dashboard.error.retry')}
            onRetry={state.retry}
          />
        ) : (metrics?.monthly.length ?? 0) === 0 ? (
          <PanelMessage
            title={t('app.dashboard.chart.emptyTitle')}
            hint={t('app.dashboard.chart.emptyHint')}
          />
        ) : (
          <MonthlyTable months={metrics?.monthly ?? []} currency={currency} />
        )}
      </Panel>
    </AnalyticsLayout>
  )
}

// The change against the previous period, as a short hint under a tile.
function changeHint(change: string | null, t: ReturnType<typeof useTranslation>['t']): string {
  return t('app.intelligence.analysis.change.hint', { change: formatPercent(change, 1) })
}

// The side-by-side comparison of the two periods.
function ComparisonTable({
  current,
  previous,
  change,
  currency,
}: {
  current: DashboardTotals
  previous: DashboardTotals
  change: { income: string | null; expenses: string | null; net: string | null }
  currency: string
}) {
  const { t } = useTranslation()
  const rows: { key: string; current: string; previous: string; change: string | null }[] = [
    {
      key: t('app.intelligence.analysis.income'),
      current: formatAmount(current.income, currency),
      previous: formatAmount(previous.income, currency),
      change: change.income,
    },
    {
      key: t('app.intelligence.analysis.expenses'),
      current: formatAmount(current.expenses, currency),
      previous: formatAmount(previous.expenses, currency),
      change: change.expenses,
    },
    {
      key: t('app.intelligence.analysis.net'),
      current: formatAmount(current.net, currency),
      previous: formatAmount(previous.net, currency),
      change: change.net,
    },
  ]

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <caption className="sr-only">{t('app.intelligence.analysis.comparisonTitle')}</caption>
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide text-subtle">
            <th scope="col" className="py-2 pr-4 font-medium">
              {t('app.intelligence.analysis.columnMetric')}
            </th>
            <th scope="col" className="py-2 pr-4 text-right font-medium">
              {t('app.intelligence.analysis.columnCurrent')}
            </th>
            <th scope="col" className="py-2 pr-4 text-right font-medium">
              {t('app.intelligence.analysis.columnPrevious')}
            </th>
            <th scope="col" className="py-2 text-right font-medium">
              {t('app.intelligence.analysis.columnChange')}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => (
            <tr key={row.key}>
              <th scope="row" className="py-2.5 pr-4 text-left font-normal text-foreground">
                {row.key}
              </th>
              <td className="tabular py-2.5 pr-4 text-right text-foreground">{row.current}</td>
              <td className="tabular py-2.5 pr-4 text-right text-muted">{row.previous}</td>
              <td className="tabular py-2.5 text-right text-foreground">
                {formatPercent(row.change, 1)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// Every expense category of the period with its previous total and its share.
function CategoryComparison({
  categories,
  currency,
}: {
  categories: AnalysisCategory[]
  currency: string
}) {
  const { t } = useTranslation()
  const total = categories.reduce((sum, entry) => sum + Number(entry.total), 0)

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
              {t('app.intelligence.analysis.categoryPrevious', {
                amount: formatAmount(entry.previousTotal, currency),
              })}
            </p>
          </li>
        )
      })}
    </ul>
  )
}
