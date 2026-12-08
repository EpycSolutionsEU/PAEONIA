// One booking as a compact row: what it was on the left, what it moved on the
// right. Income and expense are marked by colour, sign and a screen-reader
// label so they stay distinguishable without relying on colour alone.
import { useTranslation } from 'react-i18next'
import type { Transaction } from '../../lib/api'
import { formatDate } from '../../lib/format'
import { formatSigned } from './helpers'

interface TransactionItemProps {
  transaction: Transaction
  currency: string
  accountName?: string
}

export function TransactionItem({ transaction, currency, accountName }: TransactionItemProps) {
  const { t } = useTranslation()
  const amount = Number(transaction.amount)
  const isIncome = amount >= 0

  const headline =
    transaction.description ?? transaction.counterparty ?? transaction.category ?? '—'
  const details: string[] = []
  if (transaction.counterparty !== null && transaction.counterparty !== headline) {
    details.push(transaction.counterparty)
  }
  if (transaction.category !== null && transaction.category !== headline) {
    details.push(transaction.category)
  }
  details.push(formatDate(transaction.bookedAt))

  return (
    <li className="flex items-center gap-3 py-3">
      <span
        aria-hidden="true"
        className={`h-2 w-2 shrink-0 rounded-full ${isIncome ? 'bg-success' : 'bg-danger'}`}
      />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-foreground">{headline}</p>
        <p className="truncate text-xs text-subtle">{details.join(' · ')}</p>
      </div>
      <div className="shrink-0 text-right">
        <p
          className={`tabular text-sm font-semibold ${isIncome ? 'text-success' : 'text-danger'}`}
        >
          <span className="sr-only">
            {isIncome ? t('app.dashboard.transactions.income') : t('app.dashboard.transactions.expense')}
          </span>
          {formatSigned(amount, currency)}
        </p>
        {accountName !== undefined && (
          <p className="truncate text-xs text-subtle">{accountName}</p>
        )}
      </div>
    </li>
  )
}
