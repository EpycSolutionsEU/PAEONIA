// Monthly income and expenses as a compact bar chart.
//
// The chart is drawn with plain markup: every month is a column with an income
// and an expense bar, plus a hover tooltip and a screen-reader table carrying
// the same numbers. That keeps it readable at any width and avoids pulling in a
// charting library for a single graphic.
import { useTranslation } from 'react-i18next'
import type { DashboardMonth } from '../../lib/api'
import { formatAmount } from '../../lib/format'
import { Panel, PanelError, PanelMessage, PanelSkeleton } from './Panel'
import type { SectionStatus } from './helpers'

interface FinancialChartProps {
  months: DashboardMonth[]
  currency: string
  status: SectionStatus
  onRetry: () => void
  className?: string
}

export function FinancialChart({
  months,
  currency,
  status,
  onRetry,
  className,
}: FinancialChartProps) {
  const { t } = useTranslation()

  return (
    <Panel
      title={t('app.dashboard.chart.title')}
      description={t('app.dashboard.chart.description')}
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

function ChartBody({ months, currency }: { months: DashboardMonth[]; currency: string }) {
  const { t, i18n } = useTranslation()
  const max = Math.max(
    1,
    ...months.map((month) => Math.max(Number(month.income), Number(month.expenses))),
  )
  const heightOf = (value: string): number => (Number(value) / max) * 100

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
        <LegendItem color="bg-primary" label={t('app.dashboard.chart.legendIncome')} />
        <LegendItem color="bg-danger" label={t('app.dashboard.chart.legendExpenses')} />
        <LegendItem color="bg-success" label={t('app.dashboard.chart.legendNet')} shape="line" />
      </div>

      <div className="relative h-52 sm:h-60" aria-hidden="true">
        <div className="absolute inset-0 flex flex-col justify-between">
          {[0, 1, 2, 3].map((line) => (
            <span key={line} className="border-t border-border/60" />
          ))}
        </div>
        <div className="relative flex h-full items-end gap-1">
          {months.map((month, index) => (
            <div
              key={month.month}
              className="group relative flex h-full flex-1 items-end justify-center gap-[3px]"
            >
              <span
                className="w-1/3 max-w-[12px] rounded-t bg-gradient-to-t from-primary to-secondary"
                style={{
                  height: `${heightOf(month.income)}%`,
                  minHeight: Number(month.income) > 0 ? 3 : 0,
                }}
              />
              <span
                className="w-1/3 max-w-[12px] rounded-t bg-danger/75"
                style={{
                  height: `${heightOf(month.expenses)}%`,
                  minHeight: Number(month.expenses) > 0 ? 3 : 0,
                }}
              />
              <Tooltip
                month={month}
                currency={currency}
                locale={i18n.language}
                position={
                  index === 0
                    ? 'left-0'
                    : index === months.length - 1
                      ? 'right-0'
                      : 'left-1/2 -translate-x-1/2'
                }
              />
            </div>
          ))}
        </div>
      </div>

      <div className="mt-2 flex gap-1" aria-hidden="true">
        {months.map((month) => (
          <span key={month.month} className="flex-1 text-center text-[10px] text-subtle sm:text-xs">
            {shortMonth(month.month, i18n.language)}
          </span>
        ))}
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

function Tooltip({
  month,
  currency,
  locale,
  position,
}: {
  month: DashboardMonth
  currency: string
  locale: string
  position: string
}) {
  const { t } = useTranslation()
  const net = Number(month.net)

  return (
    <div
      role="tooltip"
      className={`pointer-events-none absolute bottom-full z-10 mb-2 hidden w-max rounded-lg border border-border-strong bg-surface-elevated px-3 py-2 text-xs shadow-pop group-hover:block ${position}`}
    >
      <p className="font-semibold text-foreground">{longMonth(month.month, locale)}</p>
      <dl className="mt-1.5 space-y-1">
        <TooltipRow
          label={t('app.dashboard.chart.legendIncome')}
          value={formatAmount(month.income, currency)}
          tone="text-success"
        />
        <TooltipRow
          label={t('app.dashboard.chart.legendExpenses')}
          value={formatAmount(month.expenses, currency)}
          tone="text-danger"
        />
        <TooltipRow
          label={t('app.dashboard.chart.legendNet')}
          value={formatAmount(month.net, currency)}
          tone={net < 0 ? 'text-danger' : 'text-success'}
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
