// Transaction management page: filter, list, create and delete bookings.
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { Upload } from 'lucide-react'
import { api, getErrorMessage } from '../lib/api'
import type { Account, Transaction } from '../lib/api'
import { formatAmount, formatDate } from '../lib/format'
import { Select } from '../components/ui/Select'
import { SectionNav } from '../components/navigation/SectionNav'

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
  const { t } = useTranslation()
  const [searchParams] = useSearchParams()
  const [accounts, setAccounts] = useState<Account[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // The list can be opened pre-filtered for one account, for example from the
  // transactions link on an account row.
  const [filters, setFilters] = useState<FilterState>(() => ({
    ...EMPTY_FILTERS,
    accountId: searchParams.get('accountId') ?? '',
  }))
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
      setError(t('app.transactions.selectAccountFirst'))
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
    const confirmed = window.confirm(t('app.transactions.deleteConfirm'))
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
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-foreground">{t('app.transactions.title')}</h1>
        <SectionNav links={[{ to: '/import', labelKey: 'app.sections.import', icon: Upload }]} />
      </div>

      <form
        className="card mb-6 grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4 lg:items-end"
        onSubmit={handleCreate}
      >
        <div>
          <label className="label" htmlFor="tx-account">
            {t('app.transactions.fields.account')}
          </label>
          <Select
            id="tx-account"
            value={form.accountId}
            onChange={(accountId) => setForm({ ...form, accountId })}
            placeholder={t('app.transactions.placeholders.account')}
            placeholderDisabled
            options={accounts.map((account) => ({ value: account.id, label: account.name }))}
          />
        </div>
        <div>
          <label className="label" htmlFor="tx-date">
            {t('app.transactions.fields.date')}
          </label>
          <input
            id="tx-date"
            type="date"
            required
            value={form.bookedAt}
            onChange={(event) => setForm({ ...form, bookedAt: event.target.value })}
            className="input"
          />
        </div>
        <div>
          <label className="label" htmlFor="tx-amount">
            {t('app.transactions.fields.amount')}
          </label>
          <input
            id="tx-amount"
            type="text"
            inputMode="decimal"
            required
            placeholder={t('app.transactions.placeholders.amount')}
            value={form.amount}
            onChange={(event) => setForm({ ...form, amount: event.target.value })}
            className="input"
          />
        </div>
        <div>
          <label className="label" htmlFor="tx-category">
            {t('app.transactions.fields.category')}
          </label>
          <input
            id="tx-category"
            type="text"
            value={form.category}
            onChange={(event) => setForm({ ...form, category: event.target.value })}
            className="input"
          />
        </div>
        <div>
          <label className="label" htmlFor="tx-description">
            {t('app.transactions.fields.description')}
          </label>
          <input
            id="tx-description"
            type="text"
            value={form.description}
            onChange={(event) => setForm({ ...form, description: event.target.value })}
            className="input"
          />
        </div>
        <div>
          <label className="label" htmlFor="tx-counterparty">
            {t('app.transactions.fields.counterparty')}
          </label>
          <input
            id="tx-counterparty"
            type="text"
            value={form.counterparty}
            onChange={(event) => setForm({ ...form, counterparty: event.target.value })}
            className="input"
          />
        </div>
        <div className="lg:col-span-2">
          <button
            type="submit"
            disabled={creating || accounts.length === 0}
            className="btn btn-primary"
          >
            {creating ? t('app.transactions.adding') : t('app.transactions.add')}
          </button>
          {accounts.length === 0 && (
            <p className="mt-2 text-xs text-muted">{t('app.transactions.createAccountHint')}</p>
          )}
        </div>
      </form>

      <div className="card mb-6 grid gap-4 p-6 sm:grid-cols-3">
        <div>
          <label className="label" htmlFor="filter-account">
            {t('app.transactions.filter.account')}
          </label>
          <Select
            id="filter-account"
            value={filters.accountId}
            onChange={(accountId) => setFilters({ ...filters, accountId })}
            options={[
              { value: '', label: t('app.transactions.filter.allAccounts') },
              ...accounts.map((account) => ({ value: account.id, label: account.name })),
            ]}
          />
        </div>
        <div>
          <label className="label" htmlFor="filter-from">
            {t('app.transactions.filter.from')}
          </label>
          <input
            id="filter-from"
            type="date"
            value={filters.from}
            onChange={(event) => setFilters({ ...filters, from: event.target.value })}
            className="input"
          />
        </div>
        <div>
          <label className="label" htmlFor="filter-to">
            {t('app.transactions.filter.to')}
          </label>
          <input
            id="filter-to"
            type="date"
            value={filters.to}
            onChange={(event) => setFilters({ ...filters, to: event.target.value })}
            className="input"
          />
        </div>
      </div>

      {error !== null && (
        <p className="alert-danger mb-4" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-muted">{t('app.transactions.loading')}</p>
      ) : transactions.length === 0 ? (
        <p className="text-muted">{t('app.transactions.empty')}</p>
      ) : (
        <>
          <p className="mb-2 text-sm text-muted">
            {t('app.transactions.showing', { count: transactions.length, total })}
          </p>
          <div className="card overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-surface-muted text-xs uppercase text-muted">
                <tr>
                  <th className="px-4 py-3">{t('app.transactions.columns.date')}</th>
                  <th className="px-4 py-3">{t('app.transactions.columns.description')}</th>
                  <th className="px-4 py-3">{t('app.transactions.columns.counterparty')}</th>
                  <th className="px-4 py-3">{t('app.transactions.columns.category')}</th>
                  <th className="px-4 py-3 text-right">{t('app.transactions.columns.amount')}</th>
                  <th className="px-4 py-3 text-right">{t('app.transactions.columns.actions')}</th>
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
                        className="btn btn-danger btn-sm"
                      >
                        {t('app.transactions.delete')}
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
