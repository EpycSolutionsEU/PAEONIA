// The shared frame of the analytics pages: a page header with the period
// control, plus the honest empty state for an account without any accounts.
//
// Each page supplies its own body, which renders the loading, error and empty
// states of the aggregation itself so a single failing block never hides the
// rest of the page.
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import type { Account } from '../../lib/api'
import { Panel, PanelMessage } from '../dashboard/Panel'
import type { Loadable } from '../dashboard/helpers'
import { PeriodSelector } from './PeriodSelector'

// The minimal state the frame needs: the chosen period, the account list it
// checks for emptiness, and the period change handler. Both the analytics and
// the intelligence hooks satisfy it, so the frame is shared.
export interface PeriodState {
  months: number
  accounts: Loadable<Account[]>
  changePeriod: (next: number) => void
}

interface AnalyticsLayoutProps {
  title: string
  subtitle: string
  state: PeriodState
  // The data quality page is not period-based, so it hides the period control
  // rather than offering a selection that changes nothing.
  showPeriod?: boolean
  children: ReactNode
}

export function AnalyticsLayout({
  title,
  subtitle,
  state,
  showPeriod = true,
  children,
}: AnalyticsLayoutProps) {
  const { t } = useTranslation()
  const hasAccounts = (state.accounts.data ?? []).length > 0
  const accountsEmpty = state.accounts.status === 'ready' && !hasAccounts
  // The period control stays visible while the account list is still loading so
  // the header does not shift once it arrives.
  const showPeriodControl = showPeriod && (state.accounts.status !== 'ready' || hasAccounts)

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {title}
          </h1>
          <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
        </div>
        {showPeriodControl && (
          <PeriodSelector months={state.months} onChange={state.changePeriod} />
        )}
      </header>

      {accountsEmpty ? (
        <Panel title={title}>
          <PanelMessage
            title={t('app.analytics.noAccounts')}
            hint={t('app.analytics.noAccountsHint')}
          />
          <div className="mt-2 text-center">
            <Link to="/accounts" className="btn btn-primary btn-sm">
              {t('app.analytics.addAccount')}
            </Link>
          </div>
        </Panel>
      ) : (
        children
      )}
    </div>
  )
}
