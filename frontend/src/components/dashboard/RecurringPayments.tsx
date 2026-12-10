// Recurring payments: the payees that repeat with a stable amount.
//
// The list comes straight from the deterministic backend detection; the page
// only formats it. An empty list is a real result and is shown as such.
import { useTranslation } from 'react-i18next'
import type { RecurringPayment } from '../../lib/api'
import { Panel, PanelError, PanelMessage, PanelSkeleton } from './Panel'
import { formatSigned } from './helpers'
import type { SectionStatus } from './helpers'

interface RecurringPaymentsProps {
  payments: RecurringPayment[]
  currency: string
  status: SectionStatus
  onRetry: () => void
  className?: string
}

export function RecurringPayments({
  payments,
  currency,
  status,
  onRetry,
  className,
}: RecurringPaymentsProps) {
  const { t } = useTranslation()

  return (
    <Panel
      title={t('app.insights.recurring.title')}
      description={t('app.insights.recurring.description')}
      className={className}
    >
      {status === 'loading' ? (
        <PanelSkeleton rows={4} />
      ) : status === 'error' ? (
        <PanelError
          message={t('app.dashboard.error.summary')}
          retryLabel={t('app.dashboard.error.retry')}
          onRetry={onRetry}
        />
      ) : payments.length === 0 ? (
        <PanelMessage
          title={t('app.insights.recurring.emptyTitle')}
          hint={t('app.insights.recurring.emptyHint')}
        />
      ) : (
        <ul className="divide-y divide-border">
          {payments.map((payment) => (
            <RecurringRow key={`${payment.direction}-${payment.label}`} payment={payment} currency={currency} />
          ))}
        </ul>
      )}
    </Panel>
  )
}

function RecurringRow({ payment, currency }: { payment: RecurringPayment; currency: string }) {
  const { t } = useTranslation()
  const isIncome = payment.direction === 'income'
  const details: string[] = []
  if (payment.category !== null && payment.category.trim().length > 0) {
    details.push(payment.category)
  }
  details.push(t('app.insights.recurring.bookings', { count: payment.occurrences }))

  return (
    <li className="flex items-center gap-3 py-3">
      <span
        aria-hidden="true"
        className={`h-2 w-2 shrink-0 rounded-full ${isIncome ? 'bg-success' : 'bg-danger'}`}
      />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-medium text-foreground">{payment.label}</p>
          <span className="badge badge-neutral shrink-0">
            {t(`app.insights.recurring.cadence.${payment.cadence}`)}
          </span>
        </div>
        <p className="truncate text-xs text-subtle">{details.join(' · ')}</p>
      </div>
      <div className="shrink-0 text-right">
        <p className={`tabular text-sm font-semibold ${isIncome ? 'text-success' : 'text-danger'}`}>
          {formatSigned(payment.averageAmount, currency)}
        </p>
        <p className="text-xs text-subtle">{t('app.insights.recurring.average')}</p>
      </div>
    </li>
  )
}
