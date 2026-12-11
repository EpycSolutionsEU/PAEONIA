// Findings: what the recorded figures of the period say.
//
// Every finding comes from the deterministic backend report; the wording and
// the figures it refers to are translated here, so the page never states a
// number the data does not back. An empty period shows an honest empty state
// instead of a wall of zeroes.
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { AnalyticsLayout } from '../../components/analytics/AnalyticsLayout'
import { Panel, PanelError, PanelMessage, PanelSkeleton } from '../../components/dashboard/Panel'
import { useIntelligenceReport } from '../../components/intelligence/useIntelligence'
import { api } from '../../lib/api'
import type { Insight, InsightTone } from '../../lib/api'
import { formatAmount, formatPercent } from '../../lib/format'

// The colour of the marker only. It follows the tone the backend assigned; it
// never introduces a meaning of its own.
const TONE_DOT: Record<InsightTone, string> = {
  positive: 'bg-success',
  neutral: 'bg-primary',
  warning: 'bg-warning',
}

export function IntelligenceInsightsPage() {
  const { t } = useTranslation()
  const state = useIntelligenceReport((months) => api.getInsights(months).then((r) => r.report))
  const report = state.report.data
  const insights = report?.insights ?? []
  const currency = report?.currency ?? 'EUR'

  return (
    <AnalyticsLayout
      title={t('app.intelligence.insights.title')}
      subtitle={t('app.intelligence.insights.subtitle')}
      state={state}
    >
      {state.report.status === 'loading' ? (
        <Panel title={t('app.intelligence.insights.listTitle')}>
          <PanelSkeleton rows={4} />
        </Panel>
      ) : state.report.status === 'error' ? (
        <Panel title={t('app.intelligence.insights.listTitle')}>
          <PanelError
            message={t('app.intelligence.insights.error')}
            retryLabel={t('app.dashboard.error.retry')}
            onRetry={state.retry}
          />
        </Panel>
      ) : insights.length === 0 ? (
        <Panel
          title={t('app.intelligence.insights.listTitle')}
          description={t('app.intelligence.insights.listDescription')}
        >
          <PanelMessage
            title={t('app.intelligence.insights.emptyTitle')}
            hint={t('app.intelligence.insights.emptyHint')}
          />
        </Panel>
      ) : (
        <Panel
          title={t('app.intelligence.insights.listTitle')}
          description={t('app.intelligence.insights.listDescription')}
        >
          <ul className="space-y-3">
            {insights.map((insight) => (
              <InsightRow key={insight.code} insight={insight} currency={currency} />
            ))}
          </ul>
        </Panel>
      )}
    </AnalyticsLayout>
  )
}

// One finding: a tone marker, a translated headline and the sentence that
// carries its figures.
function InsightRow({ insight, currency }: { insight: Insight; currency: string }) {
  const { t } = useTranslation()
  const title = t(`app.intelligence.insights.codes.${insight.code}.title`)
  const body = t(`app.intelligence.insights.codes.${insight.code}.body`, {
    ...insightValues(insight, currency, t),
  })

  return (
    <li className="flex items-start gap-3 rounded-xl border border-border bg-surface-elevated p-4">
      <span
        aria-hidden="true"
        className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${TONE_DOT[insight.tone]}`}
      />
      <div className="min-w-0">
        <p className="text-sm font-medium text-foreground">{title}</p>
        <p className="mt-0.5 text-sm text-muted">{body}</p>
      </div>
    </li>
  )
}

// Formats the figures of a finding for the sentence, keyed by the finding's
// code so an amount is read as money and a share as a percentage.
function insightValues(
  insight: Insight,
  currency: string,
  t: TFunction,
): Record<string, string> {
  const values = insight.values
  switch (insight.code) {
    case 'netCashflow':
      return { net: formatAmount(values.net ?? '0', currency) }
    case 'expensesChange':
    case 'incomeChange':
      return {
        current: formatAmount(values.current ?? '0', currency),
        previous: formatAmount(values.previous ?? '0', currency),
        change: formatPercent(values.change ?? null, 1),
      }
    case 'savingsRate':
      return {
        rate: formatPercent(values.rate ?? null, 1),
        net: formatAmount(values.net ?? '0', currency),
        income: formatAmount(values.income ?? '0', currency),
      }
    case 'topCategory':
      return {
        category:
          values.category === 'uncategorized'
            ? t('app.intelligence.uncategorized')
            : (values.category ?? ''),
        total: formatAmount(values.total ?? '0', currency),
        share: formatPercent(values.share ?? null, 1),
      }
    case 'recurringBurden':
      return {
        monthly: formatAmount(values.monthly ?? '0', currency),
      }
    default:
      return values
  }
}
