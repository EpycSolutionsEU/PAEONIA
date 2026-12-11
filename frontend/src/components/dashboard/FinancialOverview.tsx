// The financial overview: the whole situation of the period in a single card.
//
// The total balance is deliberately the largest element on the dashboard. The
// balance development over the period is drawn right below it with the shared
// plot, and the income, expense and net figures close the card as equal-weight
// tiles. The chart and the tiles both come from the deterministic backend
// aggregation; nothing here is estimated.
import { useTranslation } from 'react-i18next'
import type { Account, DashboardBalancePoint, DashboardTotals } from '../../lib/api'
import { formatAmount } from '../../lib/format'
import { BalanceAreaChart } from './BalanceAreaChart'
import { PanelError, PanelMessage } from './Panel'
import { groupBalances } from './helpers'
import type { SectionStatus } from './helpers'

interface FinancialOverviewProps {
  // Active accounts only; archived accounts are left out of the totals.
  accounts: Account[]
  // Null while the summary is still loading or could not be loaded.
  totals: DashboardTotals | null
  balance: DashboardBalancePoint[]
  currency: string
  months: number
  status: SectionStatus
  onRetry: () => void
}

export function FinancialOverview({
  accounts,
  totals,
  balance,
  currency,
  months,
  status,
  onRetry,
}: FinancialOverviewProps) {
  const { t } = useTranslation()
  const groups = groupBalances(accounts)
  const primary = groups[0]
  const others = groups.slice(1)
  const periodLabel = t('app.dashboard.overview.inPeriod', { count: months })

  // The balance is summed per currency from the accounts; the period figures
  // follow the currency the backend reported the aggregation in.
  const totalCurrency = primary?.currency ?? currency
  const total = primary?.total ?? 0
  const net = totals === null ? null : Number(totals.net)

  return (
    <section className="card overflow-hidden">
      <div className="relative p-6">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-0 h-48 w-72 rounded-full bg-primary/20 blur-3xl"
        />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-medium uppercase tracking-wide text-subtle">
              {t('app.dashboard.overview.totalBalance')}
            </p>
            <p className="tabular mt-3 text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
              {formatAmount(total, totalCurrency)}
            </p>
            <p className="mt-2 text-sm text-muted">
              {primary === undefined
                ? t('app.dashboard.overview.noActiveAccounts')
                : t('app.dashboard.overview.totalBalanceHint', { count: primary.accounts })}
            </p>
          </div>

          {others.length > 0 && (
            <div className="lg:pb-1">
              <p className="text-xs font-medium uppercase tracking-wide text-subtle">
                {t('app.dashboard.overview.otherBalances')}
              </p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {others.map((group) => (
                  <li
                    key={group.currency}
                    className="tabular rounded-full border border-border bg-surface-muted px-3 py-1 text-xs text-muted"
                  >
                    {group.currency} {formatAmount(group.total, group.currency)}
                  </li>
                ))}
              </ul>
              <p className="mt-2 text-xs text-subtle lg:text-right">
                {t('app.dashboard.mixedCurrency')}
              </p>
            </div>
          )}
        </div>

        <div className="relative mt-6">
          <p className="mb-3 text-xs font-medium uppercase tracking-wide text-subtle">
            {t('app.insights.balance.title')}
          </p>
          <BalanceState
            status={status}
            balance={balance}
            currency={currency}
            onRetry={onRetry}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 divide-y divide-border border-t border-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <Tile
          label={t('app.dashboard.overview.income')}
          value={totals === null ? '—' : formatAmount(totals.income, currency)}
          hint={periodLabel}
          tone="income"
        />
        <Tile
          label={t('app.dashboard.overview.expenses')}
          value={totals === null ? '—' : formatAmount(totals.expenses, currency)}
          hint={periodLabel}
          tone="expense"
        />
        <Tile
          label={t('app.dashboard.overview.net')}
          value={totals === null ? '—' : formatAmount(totals.net, currency)}
          hint={periodLabel}
          tone={net === null ? 'neutral' : net < 0 ? 'expense' : 'income'}
        />
      </div>
    </section>
  )
}

// The balance plot carries its own loading, error and empty handling so the
// hero stays honest while the summary is still on its way.
function BalanceState({
  status,
  balance,
  currency,
  onRetry,
}: {
  status: SectionStatus
  balance: DashboardBalancePoint[]
  currency: string
  onRetry: () => void
}) {
  const { t } = useTranslation()

  if (status === 'loading') {
    return (
      <div className="h-56 animate-pulse rounded-lg bg-surface-elevated sm:h-64" aria-hidden="true" />
    )
  }

  if (status === 'error') {
    return (
      <PanelError
        message={t('app.dashboard.error.summary')}
        retryLabel={t('app.dashboard.error.retry')}
        onRetry={onRetry}
      />
    )
  }

  if (balance.length === 0) {
    return (
      <PanelMessage
        title={t('app.insights.balance.emptyTitle')}
        hint={t('app.insights.balance.emptyHint')}
      />
    )
  }

  return <BalanceAreaChart points={balance} currency={currency} />
}

type Tone = 'income' | 'expense' | 'neutral'

const TONE_CLASS: Record<Tone, string> = {
  income: 'text-success',
  expense: 'text-danger',
  neutral: 'text-foreground',
}

function Tile({
  label,
  value,
  hint,
  tone,
}: {
  label: string
  value: string
  hint?: string
  tone: Tone
}) {
  return (
    <div className="p-5 lg:p-6">
      <p className="text-xs font-medium uppercase tracking-wide text-subtle">{label}</p>
      <p className={`tabular mt-2 text-xl font-semibold ${TONE_CLASS[tone]}`}>{value}</p>
      {hint !== undefined && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  )
}
