// One account as a row: identity and type on the left, balance and actions on
// the right. Editing happens in place, so a row grows into a small form instead
// of opening a second dialog. The row works the same for manual and connected
// accounts; only the opening-balance field is limited to manual accounts
// because it drives the derived balance.
import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import type { LucideIcon } from 'lucide-react'
import {
  Archive,
  Banknote,
  Bitcoin,
  Briefcase,
  Coins,
  CreditCard,
  Download,
  HandCoins,
  Hourglass,
  Landmark,
  Pencil,
  PiggyBank,
  Receipt,
  Smartphone,
  Trash,
  TrendingUp,
  Undo2,
  Wallet,
} from 'lucide-react'
import { ACCOUNT_TYPES, api, getErrorMessage } from '../../lib/api'
import type { Account, AccountSource, AccountType } from '../../lib/api'
import { formatAmount } from '../../lib/format'
import { Select } from '../ui/Select'

// The icon that represents an account type. Shared with the account detail
// view so an account looks the same wherever it appears.
export const TYPE_ICONS: Record<AccountType, LucideIcon> = {
  checking: Wallet,
  overnight: Hourglass,
  savings: PiggyBank,
  credit: CreditCard,
  business: Briefcase,
  cash: Banknote,
  investment: TrendingUp,
  crypto: Bitcoin,
  digital: Smartphone,
  loan: HandCoins,
  other: Coins,
}

interface AccountRowProps {
  account: Account
  // Reloads the account list after a change.
  onChanged: () => void
  // Surfaces a request failure at page level.
  onError: (message: string) => void
}

interface EditFormState {
  name: string
  type: AccountType
  currency: string
  openingBalance: string
  institutionName: string
  iban: string
  description: string
  archived: boolean
}

export function AccountRow({ account, onChanged, onError }: AccountRowProps) {
  const { t } = useTranslation()
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState<EditFormState>(() => toFormState(account))

  const Icon = TYPE_ICONS[account.type]
  const subtitle = [t(`profile.accountTypes.${account.type}`), account.institutionName, account.iban]
    .filter((part): part is string => part !== null && part.length > 0)
    .join(' · ')

  function startEditing(): void {
    setForm(toFormState(account))
    setEditing(true)
  }

  function save(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    setBusy(true)
    const currency = form.currency.trim().toUpperCase()
    void api
      .updateAccount(account.id, {
        name: form.name.trim(),
        type: form.type,
        currency: currency.length > 0 ? currency : 'EUR',
        institutionName: form.institutionName.trim() || null,
        iban: form.iban.trim() || null,
        description: form.description.trim() || null,
        archived: form.archived,
        // The opening balance only drives manual accounts; a connected account
        // derives its balance from the bank's reported figures.
        ...(account.source === 'manual'
          ? { openingBalance: form.openingBalance.trim().length > 0 ? form.openingBalance.trim() : '0.00' }
          : {}),
      })
      .then(() => {
        setEditing(false)
        onChanged()
      })
      .catch((cause: unknown) => {
        onError(getErrorMessage(cause))
      })
      .finally(() => {
        setBusy(false)
      })
  }

  function toggleArchive(): void {
    setBusy(true)
    void api
      .updateAccount(account.id, { archived: !account.archived })
      .then(() => {
        onChanged()
      })
      .catch((cause: unknown) => {
        onError(getErrorMessage(cause))
      })
      .finally(() => {
        setBusy(false)
      })
  }

  function remove(): void {
    const confirmed = window.confirm(t('profile.accounts.deleteConfirm', { name: account.name }))
    if (!confirmed) return
    setBusy(true)
    void api
      .deleteAccount(account.id)
      .then(() => {
        onChanged()
      })
      .catch((cause: unknown) => {
        onError(getErrorMessage(cause))
      })
      .finally(() => {
        setBusy(false)
      })
  }

  if (editing) {
    return (
      <li className="rounded-xl border border-border bg-surface-muted/40 p-3.5">
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={save}>
          <div className="sm:col-span-2">
            <label className="label" htmlFor={`acc-name-${account.id}`}>
              {t('profile.accounts.name')}
            </label>
            <input
              id={`acc-name-${account.id}`}
              type="text"
              required
              className="input"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor={`acc-type-${account.id}`}>
              {t('profile.accounts.type')}
            </label>
            <Select
              id={`acc-type-${account.id}`}
              value={form.type}
              onChange={(type) => setForm({ ...form, type: type as AccountType })}
              options={ACCOUNT_TYPES.map((type) => ({
                value: type,
                label: t(`profile.accountTypes.${type}`),
              }))}
            />
          </div>
          <div>
            <label className="label" htmlFor={`acc-currency-${account.id}`}>
              {t('profile.accounts.currency')}
            </label>
            <input
              id={`acc-currency-${account.id}`}
              type="text"
              maxLength={3}
              className="input uppercase"
              value={form.currency}
              onChange={(event) => setForm({ ...form, currency: event.target.value })}
            />
          </div>
          {account.source === 'manual' && (
            <div>
              <label className="label" htmlFor={`acc-opening-${account.id}`}>
                {t('profile.accounts.openingBalance')}
              </label>
              <input
                id={`acc-opening-${account.id}`}
                type="text"
                inputMode="decimal"
                className="input"
                value={form.openingBalance}
                onChange={(event) => setForm({ ...form, openingBalance: event.target.value })}
              />
            </div>
          )}
          <div>
            <label className="label" htmlFor={`acc-institution-${account.id}`}>
              {t('profile.accounts.institutionOptional')}
            </label>
            <input
              id={`acc-institution-${account.id}`}
              type="text"
              className="input"
              value={form.institutionName}
              onChange={(event) => setForm({ ...form, institutionName: event.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor={`acc-iban-${account.id}`}>
              {t('profile.accounts.ibanOptional')}
            </label>
            <input
              id={`acc-iban-${account.id}`}
              type="text"
              className="input"
              autoComplete="off"
              spellCheck={false}
              value={form.iban}
              onChange={(event) => setForm({ ...form, iban: event.target.value })}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor={`acc-description-${account.id}`}>
              {t('profile.accounts.description')}
            </label>
            <input
              id={`acc-description-${account.id}`}
              type="text"
              className="input"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
          </div>
          <label className="flex items-center gap-2 text-sm text-foreground">
            <input
              type="checkbox"
              className="accent-primary"
              checked={form.archived}
              onChange={(event) => setForm({ ...form, archived: event.target.checked })}
            />
            {t('profile.accounts.archived')}
          </label>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              disabled={busy}
              onClick={() => setEditing(false)}
            >
              {t('profile.accounts.cancel')}
            </button>
            <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
              {t('profile.accounts.save')}
            </button>
          </div>
        </form>
      </li>
    )
  }

  return (
    <li className="rounded-xl border border-border bg-surface-muted/40 p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary"
          >
            <Icon className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`/accounts/${encodeURIComponent(account.id)}`}
                className="truncate text-sm font-semibold text-foreground transition-colors hover:text-primary"
              >
                {account.name}
              </Link>
              <AccountBadges account={account} />
            </div>
            <p className="truncate text-xs text-subtle">{subtitle}</p>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="tabular text-sm font-semibold text-foreground">
              {formatAmount(account.balance, account.currency)}
            </p>
            {account.availableBalance !== null && (
              <p className="tabular text-xs text-subtle">
                {t('profile.accounts.availableBalance')} {formatAmount(account.availableBalance, account.currency)}
              </p>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <Link
              to={`/transactions?accountId=${encodeURIComponent(account.id)}`}
              className="icon-button h-8 w-8"
              title={t('profile.accounts.viewTransactions')}
              aria-label={t('profile.accounts.viewTransactions')}
            >
              <Receipt className="h-4 w-4" aria-hidden="true" />
            </Link>
            <button
              type="button"
              className="icon-button h-8 w-8"
              disabled={busy}
              title={t('profile.accounts.edit')}
              aria-label={t('profile.accounts.edit')}
              onClick={startEditing}
            >
              <Pencil className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              className="icon-button h-8 w-8"
              disabled={busy}
              title={account.archived ? t('profile.accounts.unarchive') : t('profile.accounts.archive')}
              aria-label={account.archived ? t('profile.accounts.unarchive') : t('profile.accounts.archive')}
              onClick={toggleArchive}
            >
              {account.archived ? (
                <Undo2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Archive className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              className="icon-button h-8 w-8 text-danger hover:text-danger"
              disabled={busy}
              title={t('profile.accounts.delete')}
              aria-label={t('profile.accounts.delete')}
              onClick={remove}
            >
              <Trash className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </li>
  )
}

// The markers next to an account name: where it came from and, for a connected
// account, whether the bank link is still healthy.
export function AccountBadges({ account }: { account: Account }) {
  const { t } = useTranslation()
  return (
    <>
      <SourceBadge source={account.source} label={t(`profile.accounts.source.${account.source}`)} />
      {account.connectionStatus !== null && <ConnectionBadge status={account.connectionStatus} />}
    </>
  )
}

// The source marker: how the account came to exist.
function SourceBadge({ source, label }: { source: AccountSource; label: string }) {
  const Icon = source === 'connected' ? Landmark : source === 'imported' ? Download : Pencil
  return (
    <span className="badge badge-neutral gap-1">
      <Icon className="h-3 w-3" aria-hidden="true" />
      {label}
    </span>
  )
}

// The connection status of a synced account, coloured by severity.
function ConnectionBadge({ status }: { status: NonNullable<Account['connectionStatus']> }) {
  const { t } = useTranslation()
  const classes =
    status === 'connected'
      ? 'badge-success'
      : status === 'pending'
        ? 'badge-neutral'
        : 'bg-danger/15 text-danger'
  return <span className={`badge ${classes}`}>{t(`profile.accounts.connection.status.${status}`)}</span>
}

function toFormState(account: Account): EditFormState {
  return {
    name: account.name,
    type: account.type,
    currency: account.currency,
    openingBalance: account.openingBalance,
    institutionName: account.institutionName ?? '',
    iban: account.iban ?? '',
    description: account.description ?? '',
    archived: account.archived,
  }
}
