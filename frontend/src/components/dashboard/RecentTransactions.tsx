// The latest bookings with a direct route to the full transaction list.
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { Account, Transaction } from '../../lib/api'
import { TransactionItem } from './TransactionItem'
import { Panel, PanelError, PanelMessage, PanelSkeleton } from './Panel'
import type { SectionStatus } from './helpers'

interface RecentTransactionsProps {
  transactions: Transaction[]
  accountsById: Map<string, Account>
  fallbackCurrency: string
  status: SectionStatus
  onRetry: () => void
  className?: string
}

export function RecentTransactions({
  transactions,
  accountsById,
  fallbackCurrency,
  status,
  onRetry,
  className,
}: RecentTransactionsProps) {
  const { t } = useTranslation()

  return (
    <Panel
      title={t('app.dashboard.transactions.title')}
      className={className}
      action={
        <Link to="/transactions" className="btn btn-ghost btn-sm">
          {t('app.dashboard.transactions.viewAll')}
        </Link>
      }
    >
      {status === 'loading' ? (
        <PanelSkeleton rows={5} />
      ) : status === 'error' ? (
        <PanelError
          message={t('app.dashboard.error.title')}
          retryLabel={t('app.dashboard.error.retry')}
          onRetry={onRetry}
        />
      ) : transactions.length === 0 ? (
        <PanelMessage
          title={t('app.dashboard.transactions.empty')}
          hint={t('app.dashboard.transactions.emptyHint')}
        />
      ) : (
        <ul className="divide-y divide-border">
          {transactions.map((transaction) => {
            const account = accountsById.get(transaction.accountId)
            return (
              <TransactionItem
                key={transaction.id}
                transaction={transaction}
                currency={account?.currency ?? fallbackCurrency}
                accountName={account?.name}
              />
            )
          })}
        </ul>
      )}
    </Panel>
  )
}
