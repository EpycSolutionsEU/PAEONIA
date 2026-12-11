// Data quality: an honest inventory of how complete the recorded data is.
//
// Every check is counted on read and flags exactly the records it counted, so a
// clean result is shown just as clearly as a caution. The page is not
// period-based; it always describes the whole data set.
import { useTranslation } from 'react-i18next'
import { AnalyticsLayout } from '../../components/analytics/AnalyticsLayout'
import { StatTile } from '../../components/analytics/StatTile'
import { useIntelligenceReport } from '../../components/intelligence/useIntelligence'
import { Panel, PanelError, PanelSkeleton } from '../../components/dashboard/Panel'
import { api } from '../../lib/api'
import type { DataQualityCheck } from '../../lib/api'

export function IntelligenceDataQualityPage() {
  const { t } = useTranslation()
  // The report covers the whole data set; the period argument is ignored.
  const state = useIntelligenceReport(() => api.getDataQuality().then((r) => r.report))
  const report = state.report.data
  const loading = state.report.status === 'loading'

  return (
    <AnalyticsLayout
      title={t('app.intelligence.dataQuality.title')}
      subtitle={t('app.intelligence.dataQuality.subtitle')}
      state={state}
      showPeriod={false}
    >
      <div className="grid gap-4 sm:grid-cols-3">
        <StatTile
          label={t('app.intelligence.dataQuality.transactions')}
          value={report === null ? '—' : String(report.transactions)}
          loading={loading}
        />
        <StatTile
          label={t('app.intelligence.dataQuality.accounts')}
          value={report === null ? '—' : String(report.accounts)}
          loading={loading}
        />
        <StatTile
          label={t('app.intelligence.dataQuality.imports')}
          value={report === null ? '—' : String(report.imports.total)}
          hint={t('app.intelligence.dataQuality.failedRows', {
            count: report?.imports.failedRows ?? 0,
          })}
          loading={loading}
        />
      </div>

      <Panel
        title={t('app.intelligence.dataQuality.checksTitle')}
        description={t('app.intelligence.dataQuality.checksDescription')}
      >
        {state.report.status === 'loading' ? (
          <PanelSkeleton rows={6} />
        ) : state.report.status === 'error' ? (
          <PanelError
            message={t('app.intelligence.dataQuality.error')}
            retryLabel={t('app.dashboard.error.retry')}
            onRetry={state.retry}
          />
        ) : (
          <ul className="divide-y divide-border">
            {(report?.checks ?? []).map((check) => (
              <CheckRow key={check.code} check={check} />
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title={t('app.intelligence.dataQuality.gapTitle')}
        description={t('app.intelligence.dataQuality.gapDescription')}
      >
        {state.report.status === 'loading' ? (
          <PanelSkeleton rows={2} />
        ) : state.report.status === 'error' ? (
          <PanelError
            message={t('app.intelligence.dataQuality.error')}
            retryLabel={t('app.dashboard.error.retry')}
            onRetry={state.retry}
          />
        ) : (report?.gapMonths.length ?? 0) === 0 ? (
          <p className="alert-success">{t('app.intelligence.dataQuality.noGaps')}</p>
        ) : (
          <p className="text-sm text-muted">
            {t('app.intelligence.dataQuality.gapMonths', {
              months: (report?.gapMonths ?? []).join(', '),
            })}
          </p>
        )}
      </Panel>
    </AnalyticsLayout>
  )
}

// One quality check: a status badge and the sentence that says exactly what it
// counted. A clean check reads as a positive statement, not just a missing
// warning.
function CheckRow({ check }: { check: DataQualityCheck }) {
  const { t } = useTranslation()
  const good = check.status === 'good'
  const text = good
    ? t(`app.intelligence.dataQuality.checks.${check.code}.good`)
    : t(`app.intelligence.dataQuality.checks.${check.code}.warning`, { count: check.count })

  return (
    <li className="flex items-start justify-between gap-4 py-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-foreground">
          {t(`app.intelligence.dataQuality.checks.${check.code}.label`)}
        </p>
        <p className="mt-0.5 text-sm text-muted">{text}</p>
      </div>
      <span className={`badge shrink-0 ${good ? 'badge-success' : 'badge-warning'}`}>
        {good
          ? t('app.intelligence.dataQuality.statusGood')
          : t('app.intelligence.dataQuality.statusWarning')}
      </span>
    </li>
  )
}
