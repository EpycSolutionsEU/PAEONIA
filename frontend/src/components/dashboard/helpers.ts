// Small derivations shared by the dashboard panels.
//
// Everything here works on the real account and transaction data the API
// returns; nothing is estimated or filled in with placeholder values.
import type { Account } from '../../lib/api'
import { formatAmount } from '../../lib/format'

// Loading state of one dashboard source. The sources are fetched separately so
// a failing aggregation never hides the accounts or bookings that did load.
export type SectionStatus = 'loading' | 'ready' | 'error'

export interface Loadable<T> {
  status: SectionStatus
  data: T | null
  error: string | null
}

export function loadingState<T>(): Loadable<T> {
  return { status: 'loading', data: null, error: null }
}

export interface CurrencyGroup {
  currency: string
  total: number
  accounts: number
}

// Sums the balances of the given accounts per currency, most used first.
//
// PAEONIA has no exchange rates, so balances of different currencies are never
// mixed into a single figure; each currency stays its own group.
export function groupBalances(accounts: Account[]): CurrencyGroup[] {
  const groups = new Map<string, CurrencyGroup>()
  for (const account of accounts) {
    const existing = groups.get(account.currency)
    if (existing === undefined) {
      groups.set(account.currency, {
        currency: account.currency,
        total: Number(account.balance),
        accounts: 1,
      })
    } else {
      existing.total += Number(account.balance)
      existing.accounts += 1
    }
  }
  return [...groups.values()].sort(
    (left, right) => right.accounts - left.accounts || left.currency.localeCompare(right.currency),
  )
}

// Formats an amount with an explicit sign, using a typographic minus.
export function formatSigned(value: string | number, currency: string): string {
  const amount = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(amount)) return String(value)
  return `${amount < 0 ? '−' : '+'}${formatAmount(Math.abs(amount), currency)}`
}

// Rounds a share to a whole percentage for display.
export function formatShare(part: number, whole: number): string {
  if (whole <= 0) return '0%'
  return `${Math.round((part / whole) * 100)}%`
}
