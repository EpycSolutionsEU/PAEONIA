// Financial insights: the income-to-expense ratio and the expense categories
// of the selected period.
//
// Both blocks are built from the aggregated bookings only; nothing is inferred
// or predicted, so an empty period simply stays empty.
import { useTranslation } from 'react-i18next'
import type { ReactNode } from 'react'
import type { DashboardCategory, DashboardTotals } from '../../lib/api'
import { formatAmount } from '../../lib/format'
import { formatShare } from './helpers'
import { Panel, PanelError, PanelMessage, PanelSkeleton } from './Panel'
import type { SectionStatus } from './helpers'

interface FinancialInsightsProps {
  categories: DashboardCategory[]
  totals: DashboardTotals | null
  currency: string
  status: SectionStatus
  onRetry: () => void
  // Optional cap on the number of categories shown. The dashboard keeps the
  // list short so the panel stays in balance with the chart beside it; the
  // insights page shows the full breakdown.
  maxCategories?: number
  action?: ReactNode
  className?: string
}

export function FinancialInsights({
  categories,
  totals,
  currency,
  status,
  onRetry,
  maxCategories,
  action,
  className,
}: FinancialInsightsProps) {
  const { t } = useTranslation()
  const visible =
    maxCategories === undefined ? categories : categories.slice(0, maxCategories)

  return (
    <Panel
      title={t('app.dashboard.insights.title')}
      description={t('app.dashboard.insights.description')}
      action={action}
      className={className}
    >
      {status === 'loading' ? (
        <PanelSkeleton rows={4} />
      ) : status === 'error' ? (
        <PanelError
          message={t('app.dashboard.error.summary')}
          retryLabel={t('app.dashboard.error.retry')}
          onRetry={onRetry}
        />
      ) : (
        <div className="space-y-5">
          <Ratio totals={totals} currency={currency} />
          {visible.length === 0 ? (
            <PanelMessage title={t('app.dashboard.insights.empty')} />
          ) : (
            <CategoryList categories={visible} currency={currency} />
          )}
        </div>
      )}
    </Panel>
  )
}

// Income against expenses as one proportional bar with both figures below it.
function Ratio({ totals, currency }: { totals: DashboardTotals | null; currency: string }) {
  const { t } = useTranslation()
  const income = Number(totals?.income ?? 0)
  const expenses = Number(totals?.expenses ?? 0)
  const sum = income + expenses

  return (
    <div>
      <p className="text-xs font-medium uppercase tracking-wide text-subtle">
        {t('app.dashboard.insights.ratioTitle')}
      </p>
      {sum <= 0 ? (
        <p className="mt-2 text-xs text-muted">{t('app.dashboard.insights.ratioEmpty')}</p>
      ) : (
        <>
          <div className="mt-2 flex h-2.5 overflow-hidden rounded-full bg-surface-muted">
            <span
              className="bg-gradient-to-r from-primary to-secondary"
              style={{ width: `${(income / sum) * 100}%` }}
            />
            <span className="bg-danger/80" style={{ width: `${(expenses / sum) * 100}%` }} />
          </div>
          <div className="mt-2 flex items-baseline justify-between gap-3 text-xs">
            <span className="text-muted">
              <span className="tabular font-medium text-success">
                {formatAmount(income, currency)}
              </span>{' '}
              {formatShare(income, sum)}
            </span>
            <span className="text-muted">
              {formatShare(expenses, sum)}{' '}
              <span className="tabular font-medium text-danger">
                {formatAmount(expenses, currency)}
              </span>
            </span>
          </div>
        </>
      )}
    </div>
  )
}

function CategoryList({
  categories,
  currency,
}: {
  categories: DashboardCategory[]
  currency: string
}) {
  const { t } = useTranslation()
  const total = categories.reduce((sum, entry) => sum + Number(entry.total), 0)

  return (
    <div>
      <p className="mb-3 text-xs font-medium uppercase tracking-wide text-subtle">
        {t('app.dashboard.insights.categories')}
      </p>
      <ul className="space-y-3">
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
    </div>
  )
}
