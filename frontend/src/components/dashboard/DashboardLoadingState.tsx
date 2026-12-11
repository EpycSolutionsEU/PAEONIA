// Skeleton of the dashboard shown while the first data is on its way. It mirrors
// the real layout so the page does not jump once the data arrives.
import { useTranslation } from 'react-i18next'
import { Panel, PanelSkeleton } from './Panel'

export function DashboardLoadingState() {
  const { t } = useTranslation()

  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <span className="sr-only">{t('app.dashboard.loading')}</span>

      {/* Hero: total balance, balance development and the period tiles. */}
      <div className="card overflow-hidden">
        <div className="p-6">
          <div className="h-3 w-28 animate-pulse rounded bg-surface-elevated" />
          <div className="mt-3 h-10 w-56 animate-pulse rounded bg-surface-elevated" />
          <div className="mt-2 h-3 w-36 animate-pulse rounded bg-surface-elevated" />
          <div className="mt-6 h-56 animate-pulse rounded-lg bg-surface-elevated sm:h-64" />
        </div>
        <div className="grid grid-cols-1 divide-y divide-border border-t border-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {[0, 1, 2].map((tile) => (
            <div key={tile} className="p-5 lg:p-6">
              <div className="h-3 w-20 animate-pulse rounded bg-surface-elevated" />
              <div className="mt-3 h-5 w-24 animate-pulse rounded bg-surface-elevated" />
            </div>
          ))}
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

      <div className="grid gap-6 xl:grid-cols-3">
        <Panel title={t('app.dashboard.transactions.title')} className="xl:col-span-2">
          <PanelSkeleton rows={6} />
        </Panel>
        <Panel title={t('app.dashboard.accounts.title')}>
          <PanelSkeleton rows={4} />
        </Panel>
      </div>
    </div>
  )
}
