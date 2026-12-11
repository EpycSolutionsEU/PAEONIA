// The balance-over-time area plot.
//
// It is shared by the dashboard hero and the insights page so the same series
// is drawn identically wherever it appears. The series is rebuilt on the
// backend from the opening balances plus the bookings, so the line never shows
// a value that was not actually there. The same figures are repeated in a
// visually hidden table so the chart stays available to screen readers.
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { TooltipContentProps } from 'recharts'
import type { DashboardBalancePoint } from '../../lib/api'
import { useChartTheme } from '../../lib/chartTheme'
import { formatAmount } from '../../lib/format'

interface BalanceAreaChartProps {
  points: DashboardBalancePoint[]
  currency: string
  // Height of the plot area. Defaults to the size the insights panel uses.
  className?: string
}

// One plotted month: the axis label and the balance value.
interface BalanceDatum {
  month: string
  label: string
  balance: number
}

export function BalanceAreaChart({ points, currency, className }: BalanceAreaChartProps) {
  const { t, i18n } = useTranslation()
  const chart = useChartTheme()
  const gradientId = useId().replace(/:/g, '')

  const data: BalanceDatum[] = points.map((point) => ({
    month: point.month,
    label: shortMonth(point.month, i18n.language),
    balance: Number(point.balance),
  }))

  // The axis hugs the balance range instead of starting at zero, so a small
  // change stays readable. The padding keeps the line off the frame.
  const values = data.map((datum) => datum.balance)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const pad = (max - min) * 0.15 || Math.max(1, Math.abs(max) * 0.1)

  return (
    <div>
      <div className={className ?? 'h-56 sm:h-64'} aria-hidden="true">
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
          {points.map((point) => (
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
