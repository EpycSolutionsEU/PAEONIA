// Compact overview of the user's accounts with a direct route to manage them.
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { Account } from '../../lib/api'
import { AccountCard } from './AccountCard'
import { Panel, PanelError, PanelMessage, PanelSkeleton } from './Panel'
import type { SectionStatus } from './helpers'

// Enough to recognise the portfolio without turning the panel into a list page.
const VISIBLE_LIMIT = 5

interface AccountsOverviewProps {
  accounts: Account[]
  status: SectionStatus
  onRetry: () => void
  className?: string
}

export function AccountsOverview({ accounts, status, onRetry, className }: AccountsOverviewProps) {
  const { t } = useTranslation()
  // Active accounts first, then alphabetically, so the order is stable.
  const sorted = [...accounts].sort(
    (left, right) =>
      Number(left.archived) - Number(right.archived) || left.name.localeCompare(right.name),
  )
  const visible = sorted.slice(0, VISIBLE_LIMIT)

  return (
    <Panel
      title={t('app.dashboard.accounts.title')}
      className={className}
      action={
        <Link to="/accounts" className="btn btn-secondary btn-sm">
          {t('app.dashboard.accounts.add')}
        </Link>
      }
    >
      {status === 'loading' ? (
        <PanelSkeleton rows={3} />
      ) : status === 'error' ? (
        <PanelError
          message={t('app.dashboard.error.title')}
          retryLabel={t('app.dashboard.error.retry')}
          onRetry={onRetry}
        />
      ) : accounts.length === 0 ? (
        <PanelMessage
          title={t('app.dashboard.accounts.empty')}
          hint={t('app.dashboard.accounts.emptyHint')}
        />
      ) : (
        <>
          <ul className="space-y-2">
            {visible.map((account) => (
              <AccountCard key={account.id} account={account} />
            ))}
          </ul>
          {accounts.length > VISIBLE_LIMIT && (
            <Link to="/accounts" className="link mt-3 inline-block text-xs">
              {t('app.dashboard.accounts.viewAll', { count: accounts.length })}
            </Link>
          )}
        </>
      )}
    </Panel>
  )
}
