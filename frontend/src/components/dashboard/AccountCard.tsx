// One account as a compact row: identity and type on the left, balance and
// status on the right. Deliberately not a large card, so several accounts fit
// into the panel without pushing the rest of the dashboard down.
import { useTranslation } from 'react-i18next'
import type { Account } from '../../lib/api'
import { formatAmount } from '../../lib/format'

export function AccountCard({ account }: { account: Account }) {
  const { t } = useTranslation()

  return (
    <li className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface-muted/50 px-3 py-2.5">
      <div className="flex min-w-0 items-center gap-2.5">
        <TypeGlyph type={account.type} />
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">{account.name}</p>
          <p className="truncate text-xs text-subtle">
            {t(`profile.accountTypes.${account.type}`)} · {account.currency}
          </p>
        </div>
      </div>
      <div className="shrink-0 text-right">
        <p className="tabular text-sm font-semibold text-foreground">
          {formatAmount(account.balance, account.currency)}
        </p>
        <span className={`badge ${account.archived ? 'badge-neutral' : 'badge-success'}`}>
          {account.archived
            ? t('app.dashboard.accounts.archived')
            : t('app.dashboard.accounts.active')}
        </span>
      </div>
    </li>
  )
}

// A small monogram standing in for an account-type icon.
function TypeGlyph({ type }: { type: Account['type'] }) {
  const initial = type.charAt(0).toUpperCase()
  return (
    <span
      aria-hidden="true"
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-xs font-semibold text-primary"
    >
      {initial}
    </span>
  )
}
