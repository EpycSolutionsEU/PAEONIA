// Greeting, page title and the period switch that drives the whole dashboard.
import { useTranslation } from 'react-i18next'

// The periods the backend aggregation accepts without becoming expensive.
const PERIODS = [3, 6, 12] as const

interface DashboardHeaderProps {
  name: string
  period: number
  onPeriodChange: (months: number) => void
  hasAccounts: boolean
}

export function DashboardHeader({
  name,
  period,
  onPeriodChange,
  hasAccounts,
}: DashboardHeaderProps) {
  const { t } = useTranslation()
  const label = t('app.dashboard.period.label')

  return (
    <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {t(`app.dashboard.greeting.${greetingKey()}`, { name })}
        </h1>
        <p className="mt-1.5 text-sm text-muted">
          {t(hasAccounts ? 'app.dashboard.subtitle' : 'app.dashboard.subtitleEmpty')}
        </p>
      </div>
      {hasAccounts && (
        <div className="shrink-0">
          <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-subtle">
            {label}
          </span>
          <div className="segmented" role="group" aria-label={label}>
            {PERIODS.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={period === value}
                onClick={() => onPeriodChange(value)}
                className={`segmented-item${period === value ? ' segmented-item-active' : ''}`}
              >
                {t(`app.dashboard.period.months${value}`)}
              </button>
            ))}
          </div>
        </div>
      )}
    </header>
  )
}

// The greeting follows the visitor's local time of day.
function greetingKey(): 'morning' | 'afternoon' | 'evening' {
  const hour = new Date().getHours()
  if (hour < 12) return 'morning'
  if (hour < 18) return 'afternoon'
  return 'evening'
}
