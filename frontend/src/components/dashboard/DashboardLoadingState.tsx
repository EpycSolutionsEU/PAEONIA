// Skeleton of the dashboard shown while the first data is on its way. It mirrors
// the real layout so the page does not jump once the data arrives.
import { useTranslation } from 'react-i18next'
import { Panel, PanelSkeleton } from './Panel'

export function DashboardLoadingState() {
  const { t } = useTranslation()

  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <span className="sr-only">{t('app.dashboard.loading')}</span>

      <div className="card overflow-hidden">
        <div className="grid lg:grid-cols-12">
          <div className="space-y-3 border-b border-border p-6 lg:col-span-5 lg:border-b-0 lg:border-r">
            <div className="h-3 w-28 animate-pulse rounded bg-surface-elevated" />
            <div className="h-9 w-48 animate-pulse rounded bg-surface-elevated" />
            <div className="h-3 w-36 animate-pulse rounded bg-surface-elevated" />
          </div>
          <div className="grid grid-cols-2 gap-4 p-5 lg:col-span-7">
            {[0, 1, 2, 3].map((tile) => (
              <div
                key={tile}
                className="h-[92px] animate-pulse rounded-xl border border-border bg-surface-muted/60"
              />
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel title={t('app.dashboard.chart.title')} className="xl:col-span-2">
          <div className="h-52 animate-pulse rounded-lg bg-surface-elevated sm:h-60" />
        </Panel>
        <Panel title={t('app.dashboard.insights.title')}>
          <PanelSkeleton rows={4} />
        </Panel>
      </div>
    </div>
  )
}
