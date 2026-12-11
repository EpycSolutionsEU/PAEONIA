// The period control shared by the analytics pages.
//
// It offers the same fixed set of periods the aggregation accepts and keeps the
// selected one visually marked, so the reader can tell which window the figures
// below belong to.
import { useTranslation } from 'react-i18next'
import { ANALYTICS_PERIODS } from './useAnalytics'

interface PeriodSelectorProps {
  months: number
  onChange: (next: number) => void
}

export function PeriodSelector({ months, onChange }: PeriodSelectorProps) {
  const { t } = useTranslation()

  return (
    <div className="shrink-0">
      <span className="mb-1.5 block text-xs font-medium uppercase tracking-wide text-subtle">
        {t('app.analytics.periodLabel')}
      </span>
      <div className="segmented" role="group" aria-label={t('app.analytics.periodLabel')}>
        {ANALYTICS_PERIODS.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={months === value}
            onClick={() => onChange(value)}
            className={`segmented-item${months === value ? ' segmented-item-active' : ''}`}
          >
            {t('app.analytics.periodMonths', { count: value })}
          </button>
        ))}
      </div>
    </div>
  )
}
