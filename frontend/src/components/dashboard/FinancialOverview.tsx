// The financial overview: the primary figure of the dashboard next to the
// period figures that put it in context.
//
// The total balance is deliberately the largest element on the page; the
// income, expense, net and account figures sit beside it as equal-weight tiles.
import { useTranslation } from 'react-i18next'
import type { Account, DashboardTotals } from '../../lib/api'
import { formatAmount } from '../../lib/format'
import { groupBalances } from './helpers'

interface FinancialOverviewProps {
  // Active accounts only; archived accounts are left out of the totals.
  accounts: Account[]
  // Null while the summary is still loading or could not be loaded.
  totals: DashboardTotals | null
  months: number
}

export function FinancialOverview({ accounts, totals, months }: FinancialOverviewProps) {
  const { t } = useTranslation()
  const groups = groupBalances(accounts)
  const primary = groups[0]
  const others = groups.slice(1)
  const periodLabel = t('app.dashboard.overview.inPeriod', { count: months })

  const currency = primary?.currency ?? 'EUR'
  const total = primary?.total ?? 0
  const net = totals === null ? null : Number(totals.net)

  return (
    <section className="card overflow-hidden">
      <div className="grid lg:grid-cols-12">
        <div className="relative flex flex-col justify-center border-b border-border p-6 lg:col-span-5 lg:border-b-0 lg:border-r">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-0 h-48 w-72 rounded-full bg-primary/20 blur-3xl"
          />
          <div className="relative">
            <p className="text-xs font-medium uppercase tracking-wide text-subtle">
              {t('app.dashboard.overview.totalBalance')}
            </p>
            <p className="tabular mt-3 text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
              {formatAmount(total, currency)}
            </p>
            <p className="mt-2 text-sm text-muted">
              {primary === undefined
                ? t('app.dashboard.overview.noActiveAccounts')
                : t('app.dashboard.overview.totalBalanceHint', { count: primary.accounts })}
            </p>

            {others.length > 0 && (
              <div className="mt-4">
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
                <p className="mt-3 text-xs text-subtle">{t('app.dashboard.mixedCurrency')}</p>
              </div>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 p-5 lg:col-span-7 lg:grid-cols-2">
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
          <Tile
            label={t('app.dashboard.overview.activeAccounts')}
            value={String(accounts.length)}
            tone="neutral"
          />
        </div>
      </div>
    </section>
  )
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
    <div className="rounded-xl border border-border bg-surface-muted/60 p-4">
      <p className="text-xs font-medium uppercase tracking-wide text-subtle">{label}</p>
      <p className={`tabular mt-2 text-lg font-semibold ${TONE_CLASS[tone]}`}>{value}</p>
      {hint !== undefined && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  )
}
