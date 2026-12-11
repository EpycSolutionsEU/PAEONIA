// Monthly income, expenses and net cash flow as a composed bar/line chart.
//
// The chart is drawn with Recharts so the axis, grid and tooltip come from a
// tested library, while the colours and the surrounding chrome are taken from
// PAEONIA's own design tokens (see `lib/chartTheme.ts`). The same numbers are
// repeated in a visually hidden table so the chart stays available to screen
// readers.
import { useId } from 'react'
import { useTranslation } from 'react-i18next'
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { TooltipContentProps } from 'recharts'
import type { DashboardMonth } from '../../lib/api'
import { useChartTheme } from '../../lib/chartTheme'
import { formatAmount } from '../../lib/format'
import { Panel, PanelError, PanelMessage, PanelSkeleton } from './Panel'
import type { SectionStatus } from './helpers'

interface FinancialChartProps {
  months: DashboardMonth[]
  currency: string
  status: SectionStatus
  onRetry: () => void
  // Optional panel heading. The dashboard keeps the default wording; the
  // cash flow page labels the same plot for its own context.
  title?: string
  description?: string
  className?: string
}

export function FinancialChart({
  months,
  currency,
  status,
  onRetry,
  title,
  description,
  className,
}: FinancialChartProps) {
  const { t } = useTranslation()

  return (
    <Panel
      title={title ?? t('app.dashboard.chart.title')}
      description={description ?? t('app.dashboard.chart.description')}
      className={className}
    >
      {status === 'loading' ? (
        <PanelSkeleton rows={5} />
      ) : status === 'error' ? (
        <PanelError
          message={t('app.dashboard.chart.error')}
          retryLabel={t('app.dashboard.error.retry')}
          onRetry={onRetry}
        />
      ) : isFlat(months) ? (
        <PanelMessage
          title={t('app.dashboard.chart.emptyTitle')}
          hint={t('app.dashboard.chart.emptyHint')}
        />
      ) : (
        <ChartBody months={months} currency={currency} />
      )}
    </Panel>
  )
}

// True when the period holds no bookings at all, so there is nothing to plot.
function isFlat(months: DashboardMonth[]): boolean {
  return months.every((month) => Number(month.income) === 0 && Number(month.expenses) === 0)
}

// One plotted month. `label` is the short axis label, `month` keeps the raw
// value so the tooltip can spell out the full month name.
interface ChartDatum {
  month: string
  label: string
  income: number
  expenses: number
  net: number
}

function ChartBody({ months, currency }: { months: DashboardMonth[]; currency: string }) {
  const { t, i18n } = useTranslation()
  const chart = useChartTheme()
  // Gradient ids must be unique per chart; `useId` returns colons, which are
  // stripped because the id is referenced from a `url(...)` fragment.
  const gradientId = useId().replace(/:/g, '')

  const data: ChartDatum[] = months.map((month) => ({
    month: month.month,
    label: shortMonth(month.month, i18n.language),
    income: Number(month.income),
    expenses: Number(month.expenses),
    net: Number(month.net),
  }))

  // The axis spans from the largest figure down to zero, and below it when the
  // net cash flow of some month is negative.
  const values = data.flatMap((datum) => [datum.income, datum.expenses, datum.net])
  const yMax = Math.max(1, ...values)
  const yMin = Math.min(0, ...values)

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
        <LegendItem color="bg-chart-income" label={t('app.dashboard.chart.legendIncome')} />
        <LegendItem color="bg-chart-expense" label={t('app.dashboard.chart.legendExpenses')} />
        <LegendItem color="bg-chart-net" label={t('app.dashboard.chart.legendNet')} shape="line" />
      </div>

      <div className="h-64 sm:h-72" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 12, right: 4, bottom: 0, left: 4 }} barGap={3}>
            <defs>
              <linearGradient id={`${gradientId}-income`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={chart.income} stopOpacity={1} />
                <stop offset="100%" stopColor={chart.income} stopOpacity={0.55} />
              </linearGradient>
              <linearGradient id={`${gradientId}-expense`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={chart.expense} stopOpacity={1} />
                <stop offset="100%" stopColor={chart.expense} stopOpacity={0.55} />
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
            <YAxis hide domain={[yMin, yMax]} />
            <Tooltip
              cursor={{ fill: chart.grid }}
              content={(props: TooltipContentProps) => (
                <ChartTooltip {...props} currency={currency} locale={i18n.language} />
              )}
            />
            <Bar
              dataKey="income"
              fill={`url(#${gradientId}-income)`}
              radius={[4, 4, 0, 0]}
              maxBarSize={16}
              isAnimationActive={false}
            />
            <Bar
              dataKey="expenses"
              fill={`url(#${gradientId}-expense)`}
              radius={[4, 4, 0, 0]}
              maxBarSize={16}
              isAnimationActive={false}
            />
            <Line
              dataKey="net"
              type="monotone"
              stroke={chart.net}
              strokeWidth={2.5}
              strokeLinecap="round"
              dot={false}
              activeDot={{ r: 4, strokeWidth: 0, fill: chart.net }}
              isAnimationActive={false}
            />
          </ComposedChart>
        </ResponsiveContainer>
      </div>

      <table className="sr-only">
        <caption>{t('app.dashboard.chart.tableCaption')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('app.dashboard.chart.columnMonth')}</th>
            <th scope="col">{t('app.dashboard.chart.columnIncome')}</th>
            <th scope="col">{t('app.dashboard.chart.columnExpenses')}</th>
            <th scope="col">{t('app.dashboard.chart.columnNet')}</th>
          </tr>
        </thead>
        <tbody>
          {months.map((month) => (
            <tr key={month.month}>
              <th scope="row">{longMonth(month.month, i18n.language)}</th>
              <td>{formatAmount(month.income, currency)}</td>
              <td>{formatAmount(month.expenses, currency)}</td>
              <td>{formatAmount(month.net, currency)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

// The hover card. It reuses the product's surface tokens so it matches the rest
// of the interface instead of Recharts' default styling.
function ChartTooltip({
  active,
  payload,
  currency,
  locale,
}: TooltipContentProps & { currency: string; locale: string }) {
  const { t } = useTranslation()
  const datum = payload[0]?.payload as ChartDatum | undefined

  if (active !== true || datum === undefined) {
    return null
  }

  return (
    <div className="rounded-lg border border-border-strong bg-surface-elevated px-3 py-2 text-xs shadow-pop">
      <p className="font-semibold text-foreground">{longMonth(datum.month, locale)}</p>
      <dl className="mt-1.5 space-y-1">
        <TooltipRow
          label={t('app.dashboard.chart.legendIncome')}
          value={formatAmount(datum.income, currency)}
          tone="text-success"
        />
        <TooltipRow
          label={t('app.dashboard.chart.legendExpenses')}
          value={formatAmount(datum.expenses, currency)}
          tone="text-danger"
        />
        <TooltipRow
          label={t('app.dashboard.chart.legendNet')}
          value={formatAmount(datum.net, currency)}
          tone={datum.net < 0 ? 'text-danger' : 'text-success'}
        />
      </dl>
    </div>
  )
}

function TooltipRow({ label, value, tone }: { label: string; value: string; tone: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-subtle">{label}</dt>
      <dd className={`tabular font-medium ${tone}`}>{value}</dd>
    </div>
  )
}

function LegendItem({
  color,
  label,
  shape = 'bar',
}: {
  color: string
  label: string
  shape?: 'bar' | 'line'
}) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span
        aria-hidden="true"
        className={`${color} ${shape === 'line' ? 'h-0.5 w-4 rounded-full' : 'h-2.5 w-2.5 rounded-sm'}`}
      />
      {label}
    </span>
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
