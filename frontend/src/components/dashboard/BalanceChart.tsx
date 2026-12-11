// Balance development: the balance at the end of every month of the period.
//
// The series is rebuilt on the backend from the opening balances plus the
// bookings, so the line never shows a value that was not actually there. The
// plot itself lives in the shared `BalanceAreaChart`, which the dashboard hero
// draws with the very same series.
import { useTranslation } from 'react-i18next'
import type { DashboardBalancePoint } from '../../lib/api'
import { formatAmount } from '../../lib/format'
import { BalanceAreaChart } from './BalanceAreaChart'
import { Panel, PanelError, PanelMessage, PanelSkeleton } from './Panel'
import { formatSigned } from './helpers'
import type { SectionStatus } from './helpers'

interface BalanceChartProps {
  balance: DashboardBalancePoint[]
  currency: string
  status: SectionStatus
  onRetry: () => void
  className?: string
}

export function BalanceChart({ balance, currency, status, onRetry, className }: BalanceChartProps) {
  const { t } = useTranslation()

  return (
    <Panel
      title={t('app.insights.balance.title')}
      description={t('app.insights.balance.description')}
      className={className}
    >
      {status === 'loading' ? (
        <PanelSkeleton rows={5} />
      ) : status === 'error' ? (
        <PanelError
          message={t('app.dashboard.error.summary')}
          retryLabel={t('app.dashboard.error.retry')}
          onRetry={onRetry}
        />
      ) : balance.length === 0 ? (
        <PanelMessage
          title={t('app.insights.balance.emptyTitle')}
          hint={t('app.insights.balance.emptyHint')}
        />
      ) : (
        <BalanceBody balance={balance} currency={currency} />
      )}
    </Panel>
  )
}

// The current balance and the change over the period, above the shared plot.
function BalanceBody({
  balance,
  currency,
}: {
  balance: DashboardBalancePoint[]
  currency: string
}) {
  const { t } = useTranslation()
  const first = balance[0]
  const last = balance[balance.length - 1]
  const delta =
    first !== undefined && last !== undefined ? Number(last.balance) - Number(first.balance) : 0

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-subtle">
            {t('app.insights.balance.latest')}
          </p>
          <p className="tabular mt-1 text-2xl font-semibold tracking-tight text-foreground">
            {formatAmount(last?.balance ?? 0, currency)}
          </p>
        </div>
        <p className="text-xs text-muted">
          {t('app.insights.balance.change')}{' '}
          <span className={`tabular font-medium ${delta < 0 ? 'text-danger' : 'text-success'}`}>
            {formatSigned(delta, currency)}
          </span>
        </p>
      </div>

      <BalanceAreaChart points={balance} currency={currency} />
    </div>
  )
}
