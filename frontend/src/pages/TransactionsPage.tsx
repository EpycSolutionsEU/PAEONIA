// Transaction management page: filter, list, create and delete bookings.
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { api, getErrorMessage } from '../lib/api'
import type { Account, Transaction } from '../lib/api'
import { formatAmount, formatDate } from '../lib/format'

const PAGE_LIMIT = 50

interface FilterState {
  accountId: string
  from: string
  to: string
}

interface CreateFormState {
  accountId: string
  bookedAt: string
  amount: string
  description: string
  counterparty: string
  category: string
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

const EMPTY_FILTERS: FilterState = { accountId: '', from: '', to: '' }

export function TransactionsPage() {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS)
  const [form, setForm] = useState<CreateFormState>({
    accountId: '',
    bookedAt: today(),
    amount: '',
    description: '',
    counterparty: '',
    category: '',
  })
  const [creating, setCreating] = useState(false)
  const [busy, setBusy] = useState(false)

  const currencyOf = useCallback(
    (accountId: string): string =>
      accounts.find((account) => account.id === accountId)?.currency ?? 'EUR',
    [accounts],
  )

  useEffect(() => {
    let active = true
    api
      .listAccounts()
      .then((result) => {
        if (active) {
          setAccounts(result.accounts)
          setForm((current) =>
            current.accountId === '' && result.accounts.length > 0
              ? { ...current, accountId: result.accounts[0]?.id ?? '' }
              : current,
          )
        }
      })
      .catch((cause) => {
        if (active) setError(getErrorMessage(cause))
      })
    return () => {
      active = false
    }
  }, [])

  const loadTransactions = useCallback((): Promise<void> => {
    return api
      .listTransactions({
        accountId: filters.accountId || undefined,
        from: filters.from || undefined,
        to: filters.to || undefined,
        limit: PAGE_LIMIT,
      })
      .then((result) => {
        setTransactions(result.transactions)
        setTotal(result.total)
        setError(null)
      })
      .catch((cause: unknown) => {
        setError(getErrorMessage(cause))
      })
      .finally(() => {
        setLoading(false)
      })
  }, [filters])

  useEffect(() => {
    void loadTransactions()
  }, [loadTransactions])

  async function handleCreate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    setError(null)
    if (form.accountId === '') {
      setError('Select an account first.')
      return
    }
    setCreating(true)
    try {
      await api.createTransaction({
        accountId: form.accountId,
        bookedAt: form.bookedAt,
        amount: form.amount.trim(),
        description: form.description.trim() || null,
        counterparty: form.counterparty.trim() || null,
        category: form.category.trim() || null,
      })
      setForm({
        accountId: form.accountId,
        bookedAt: today(),
        amount: '',
        description: '',
        counterparty: '',
        category: '',
      })
      await loadTransactions()
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setCreating(false)
    }
  }

  async function handleDelete(transaction: Transaction): Promise<void> {
    const confirmed = window.confirm('Delete this transaction? This cannot be undone.')
    if (!confirmed) return
    setError(null)
    setBusy(true)
    try {
      await api.deleteTransaction(transaction.id)
      await loadTransactions()
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <h1 className="mb-6 text-2xl font-semibold text-foreground">Transactions</h1>

      <form
        className="mb-6 grid gap-4 rounded-xl border border-border bg-surface p-6 shadow-sm sm:grid-cols-2 lg:grid-cols-4 lg:items-end"
        onSubmit={handleCreate}
      >
        <div>
          <label className="mb-1 block text-sm font-medium text-foreground" htmlFor="tx-account">
            Account
          </label>
          <select
            id="tx-account"
            required
            value={form.accountId}
            onChange={(event) => setForm({ ...form, accountId: event.target.value })}
            className="w-full rounded-md border border-border px-3 py-2 text-sm focus:border-primary focus:outline-none"
          >
            <option value="" disabled>
              Select an account
            </option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-foreground" htmlFor="tx-date">
            Date
          </label>
          <input
            id="tx-date"
            type="date"
            required
            value={form.bookedAt}
            onChange={(event) => setForm({ ...form, bookedAt: event.target.value })}
            className="w-full rounded-md border border-border px-3 py-2 text-sm focus:border-primary focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-foreground" htmlFor="tx-amount">
            Amount
          </label>
          <input
            id="tx-amount"
            type="text"
            inputMode="decimal"
            required
            placeholder="e.g. 12.34 or -12.34"
            value={form.amount}
            onChange={(event) => setForm({ ...form, amount: event.target.value })}
            className="w-full rounded-md border border-border px-3 py-2 text-sm focus:border-primary focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-foreground" htmlFor="tx-category">
            Category
          </label>
          <input
            id="tx-category"
            type="text"
            value={form.category}
            onChange={(event) => setForm({ ...form, category: event.target.value })}
            className="w-full rounded-md border border-border px-3 py-2 text-sm focus:border-primary focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-foreground" htmlFor="tx-description">
            Description
          </label>
          <input
            id="tx-description"
            type="text"
            value={form.description}
            onChange={(event) => setForm({ ...form, description: event.target.value })}
            className="w-full rounded-md border border-border px-3 py-2 text-sm focus:border-primary focus:outline-none"
          />
        </div>
        <div>
          <label
            className="mb-1 block text-sm font-medium text-foreground"
            htmlFor="tx-counterparty"
          >
            Counterparty
          </label>
          <input
            id="tx-counterparty"
            type="text"
            value={form.counterparty}
            onChange={(event) => setForm({ ...form, counterparty: event.target.value })}
            className="w-full rounded-md border border-border px-3 py-2 text-sm focus:border-primary focus:outline-none"
          />
        </div>
        <div className="lg:col-span-2">
          <button
            type="submit"
            disabled={creating || accounts.length === 0}
            className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-primary-hover active:bg-primary-active disabled:cursor-not-allowed disabled:opacity-60"
          >
            {creating ? 'Adding...' : 'Add transaction'}
          </button>
          {accounts.length === 0 && (
            <p className="mt-2 text-xs text-muted">Create an account before adding transactions.</p>
          )}
        </div>
      </form>

      <div className="mb-6 grid gap-4 rounded-xl border border-border bg-surface p-6 shadow-sm sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-sm font-medium text-foreground" htmlFor="filter-account">
            Filter by account
          </label>
          <select
            id="filter-account"
            value={filters.accountId}
            onChange={(event) => setFilters({ ...filters, accountId: event.target.value })}
            className="w-full rounded-md border border-border px-3 py-2 text-sm focus:border-primary focus:outline-none"
          >
            <option value="">All accounts</option>
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-foreground" htmlFor="filter-from">
            From
          </label>
          <input
            id="filter-from"
            type="date"
            value={filters.from}
            onChange={(event) => setFilters({ ...filters, from: event.target.value })}
            className="w-full rounded-md border border-border px-3 py-2 text-sm focus:border-primary focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-foreground" htmlFor="filter-to">
            To
          </label>
          <input
            id="filter-to"
            type="date"
            value={filters.to}
            onChange={(event) => setFilters({ ...filters, to: event.target.value })}
            className="w-full rounded-md border border-border px-3 py-2 text-sm focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      {error !== null && (
        <p className="mb-4 rounded-md bg-danger/10 px-4 py-3 text-sm text-danger" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-muted">Loading transactions...</p>
      ) : transactions.length === 0 ? (
        <p className="text-muted">No transactions found.</p>
      ) : (
        <>
          <p className="mb-2 text-sm text-muted">
            Showing {transactions.length} of {total} transactions.
          </p>
          <div className="overflow-x-auto rounded-xl border border-border bg-surface shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Description</th>
                  <th className="px-4 py-3">Counterparty</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {transactions.map((transaction) => (
                  <tr key={transaction.id} className="border-b border-border last:border-0">
                    <td className="whitespace-nowrap px-4 py-3 text-muted">
                      {formatDate(transaction.bookedAt)}
                    </td>
                    <td className="px-4 py-3 text-foreground">{transaction.description ?? '-'}</td>
                    <td className="px-4 py-3 text-muted">{transaction.counterparty ?? '-'}</td>
                    <td className="px-4 py-3 text-muted">{transaction.category ?? '-'}</td>
                    <td className="px-4 py-3 text-right text-foreground">
                      {formatAmount(transaction.amount, currencyOf(transaction.accountId))}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDelete(transaction)}
                        className="rounded-md border border-danger/40 px-3 py-1 text-xs font-medium text-danger hover:bg-danger/10 disabled:opacity-60"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
