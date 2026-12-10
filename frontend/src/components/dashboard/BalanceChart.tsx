// Balance development: the balance at the end of every month of the period.
//
// The series is rebuilt on the backend from the opening balances plus the
// bookings, so the line never shows a value that was not actually there. The
// same figures are repeated in a visually hidden table so the chart stays
// available to screen readers.
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { TooltipContentProps } from 'recharts'
import type { DashboardBalancePoint } from '../../lib/api'
import { useChartTheme } from '../../lib/chartTheme'
import { formatAmount } from '../../lib/format'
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

// One plotted month: the axis label and the balance value.
interface BalanceDatum {
  month: string
  label: string
  balance: number
}

function BalanceBody({
  balance,
  currency,
}: {
  balance: DashboardBalancePoint[]
  currency: string
}) {
  const { t, i18n } = useTranslation()
  const chart = useChartTheme()
  const gradientId = useId().replace(/:/g, '')

  const data: BalanceDatum[] = balance.map((point) => ({
    month: point.month,
    label: shortMonth(point.month, i18n.language),
    balance: Number(point.balance),
  }))

  const first = data[0]
  const last = data[data.length - 1]
  const delta = first !== undefined && last !== undefined ? last.balance - first.balance : 0

  // The axis hugs the balance range instead of starting at zero, so a small
  // change stays readable. The padding keeps the line off the frame.
  const values = data.map((datum) => datum.balance)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const pad = (max - min) * 0.15 || Math.max(1, Math.abs(max) * 0.1)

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

      <div className="h-56 sm:h-64" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 12, right: 4, bottom: 0, left: 4 }}>
            <defs>
              <linearGradient id={`${gradientId}-balance`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={chart.net} stopOpacity={0.35} />
                <stop offset="100%" stopColor={chart.net} stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke={chart.grid} />
            <XAxis
              dataKey="label"
              tickLine={false}
              axisLine={false}
              tickMargin={10}
              tick={{ fill: chart.axis, fontSize: 11 }}
            />
            <YAxis hide domain={[min - pad, max + pad]} />
            <Tooltip
              cursor={{ stroke: chart.grid }}
              content={(props: TooltipContentProps) => (
                <BalanceTooltip {...props} currency={currency} locale={i18n.language} />
              )}
            />
            <Area
              dataKey="balance"
              type="monotone"
              stroke={chart.net}
              strokeWidth={2.5}
              strokeLinecap="round"
              fill={`url(#${gradientId}-balance)`}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 0, fill: chart.net }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <table className="sr-only">
        <caption>{t('app.insights.balance.tableCaption')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('app.dashboard.chart.columnMonth')}</th>
            <th scope="col">{t('app.insights.balance.columnBalance')}</th>
          </tr>
        </thead>
        <tbody>
          {balance.map((point) => (
            <tr key={point.month}>
              <th scope="row">{longMonth(point.month, i18n.language)}</th>
              <td>{formatAmount(point.balance, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// The hover card, styled with the product's own surface tokens.
function BalanceTooltip({
  active,
  payload,
  currency,
  locale,
}: TooltipContentProps & { currency: string; locale: string }) {
  const { t } = useTranslation()
  const datum = payload[0]?.payload as BalanceDatum | undefined

  if (active !== true || datum === undefined) {
    return null
  }

  return (
    <div className="rounded-lg border border-border-strong bg-surface-elevated px-3 py-2 text-xs shadow-pop">
      <p className="font-semibold text-foreground">{longMonth(datum.month, locale)}</p>
      <p className="tabular mt-1 font-medium text-foreground">
        {formatAmount(datum.balance, currency)}
      </p>
      <p className="mt-0.5 text-subtle">{t('app.insights.balance.tooltipLabel')}</p>
    </div>
  )
}

function monthDate(month: string): Date {
  return new Date(`${month}-01T00:00:00`)
}

function shortMonth(month: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { month: 'short' }).format(monthDate(month))
}

function longMonth(month: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(
    monthDate(month),
  )
}
