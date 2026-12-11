// Transaction management page: filter, search, sort, page, create, edit and
// delete bookings.
//
// The list is driven entirely by the backend query, so the filters, the search
// term, the ordering and the page always describe the same result set. Editing
// happens in place: a row grows into a small form instead of opening a dialog.
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { Pencil, Plus, Upload } from 'lucide-react'
import { api, getErrorMessage, TRANSACTION_SORTS } from '../lib/api'
import type { Account, Transaction, TransactionSort } from '../lib/api'
import { formatAmount, formatDate } from '../lib/format'
import { Select } from '../components/ui/Select'
import { SectionNav } from '../components/navigation/SectionNav'
import { PanelMessage, PanelSkeleton } from '../components/dashboard/Panel'

const PAGE_LIMIT = 50

interface FilterState {
  accountId: string
  from: string
  to: string
  search: string
}

interface CreateFormState {
  accountId: string
  bookedAt: string
  amount: string
  description: string
  counterparty: string
  category: string
}

interface EditFormState {
  bookedAt: string
  amount: string
  description: string
  counterparty: string
  category: string
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

const EMPTY_FILTERS: FilterState = { accountId: '', from: '', to: '', search: '' }

export function TransactionsPage() {
  const { t } = useTranslation()
  const [searchParams] = useSearchParams()
  const [accounts, setAccounts] = useState<Account[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [sort, setSort] = useState<TransactionSort>('date_desc')
  const [page, setPage] = useState(0)
  // The list can be opened pre-filtered for one account, for example from the
  // transactions link on an account row.
  const [filters, setFilters] = useState<FilterState>(() => ({
    ...EMPTY_FILTERS,
    accountId: searchParams.get('accountId') ?? '',
  }))
  // The search field is debounced, so typing does not fire a request per key.
  const [searchInput, setSearchInput] = useState('')
  const [form, setForm] = useState<CreateFormState>({
    accountId: '',
    bookedAt: today(),
    amount: '',
    description: '',
    counterparty: '',
    category: '',
  })
  const [creating, setCreating] = useState(false)
  // The entry form stays out of the way until it is asked for, so the page
  // leads with the filters and the list instead of an empty form.
  const [showCreate, setShowCreate] = useState(false)
  const [busy, setBusy] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState<EditFormState>({
    bookedAt: today(),
    amount: '',
    description: '',
    counterparty: '',
    category: '',
  })
  const [savingEdit, setSavingEdit] = useState(false)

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

  // Keeps the debounced search field and the applied filter in step.
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((current) =>
        current.search === searchInput ? current : { ...current, search: searchInput },
      )
      setPage(0)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchInput])

  const loadTransactions = useCallback((): Promise<void> => {
    return api
      .listTransactions({
        accountId: filters.accountId || undefined,
        from: filters.from || undefined,
        to: filters.to || undefined,
        search: filters.search || undefined,
        sort,
        limit: PAGE_LIMIT,
        offset: page * PAGE_LIMIT,
      })
      .then((result) => {
        setTransactions(result.transactions)
        setTotal(result.total)
        setError(null)
        // A deletion can empty the last page; fall back to the first one.
        if (result.transactions.length === 0 && page > 0) {
          setPage(0)
        }
      })
      .catch((cause: unknown) => {
        setError(getErrorMessage(cause))
      })
      .finally(() => {
        setLoading(false)
      })
  }, [filters, sort, page])

  useEffect(() => {
    void loadTransactions()
  }, [loadTransactions])

  function applyFilters(patch: Partial<FilterState>): void {
    setFilters((current) => ({ ...current, ...patch }))
    setPage(0)
  }

  function resetFilters(): void {
    setSearchInput('')
    setFilters(EMPTY_FILTERS)
    setPage(0)
  }

  function changeSort(next: TransactionSort): void {
    setSort(next)
    setPage(0)
  }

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

  function startEditing(transaction: Transaction): void {
    setEditingId(transaction.id)
    setEditForm({
      bookedAt: transaction.bookedAt,
      amount: transaction.amount,
      description: transaction.description ?? '',
      counterparty: transaction.counterparty ?? '',
      category: transaction.category ?? '',
    })
  }

  async function handleSaveEdit(
    event: FormEvent<HTMLFormElement>,
    transaction: Transaction,
  ): Promise<void> {
    event.preventDefault()
    setError(null)
    setSavingEdit(true)
    try {
      await api.updateTransaction(transaction.id, {
        bookedAt: editForm.bookedAt,
        amount: editForm.amount.trim(),
        description: editForm.description.trim() || null,
        counterparty: editForm.counterparty.trim() || null,
        category: editForm.category.trim() || null,
      })
      setEditingId(null)
      await loadTransactions()
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setSavingEdit(false)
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

  const pages = Math.max(1, Math.ceil(total / PAGE_LIMIT))
  const hasFilters =
    filters.accountId !== '' || filters.from !== '' || filters.to !== '' || filters.search !== ''

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {t('app.transactions.title')}
          </h1>
          <p className="mt-1.5 text-sm text-muted">{t('app.transactions.subtitle')}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <SectionNav links={[{ to: '/import', labelKey: 'app.sections.import', icon: Upload }]} />
          <button
            type="button"
            className="btn btn-primary"
            aria-expanded={showCreate}
            onClick={() => setShowCreate((current) => !current)}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('app.transactions.add')}
          </button>
        </div>
      </header>

      <form
        className={`card grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4 lg:items-end${
          showCreate ? '' : ' hidden'
        }`}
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

      <div className="card grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
        <div>
          <label className="label" htmlFor="filter-account">
            {t('app.transactions.filter.account')}
          </label>
          <Select
            id="filter-account"
            value={filters.accountId}
            onChange={(accountId) => applyFilters({ accountId })}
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
            onChange={(event) => applyFilters({ from: event.target.value })}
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
            onChange={(event) => applyFilters({ to: event.target.value })}
            className="input"
          />
        </div>
        <div>
          <label className="label" htmlFor="filter-sort">
            {t('app.transactions.filter.sort')}
          </label>
          <Select
            id="filter-sort"
            value={sort}
            onChange={(value) => changeSort(value as TransactionSort)}
            options={TRANSACTION_SORTS.map((value) => ({
              value,
              label: t(`app.transactions.sort.${value}`),
            }))}
          />
        </div>
        <div className="sm:col-span-2 lg:col-span-3">
          <label className="label" htmlFor="filter-search">
            {t('app.transactions.filter.search')}
          </label>
          <input
            id="filter-search"
            type="search"
            value={searchInput}
            placeholder={t('app.transactions.filter.searchPlaceholder')}
            onChange={(event) => setSearchInput(event.target.value)}
            className="input"
          />
        </div>
        <div className="flex sm:col-span-2 lg:col-span-1">
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!hasFilters && searchInput === ''}
            onClick={resetFilters}
          >
            {t('app.transactions.filter.reset')}
          </button>
        </div>
      </div>

      {error !== null && (
        <p className="alert-danger" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <div className="card p-6">
          <PanelSkeleton rows={8} />
        </div>
      ) : transactions.length === 0 ? (
        <div className="card p-6">
          <PanelMessage
            title={hasFilters ? t('app.transactions.emptyFiltered') : t('app.transactions.empty')}
          />
        </div>
      ) : (
        <>
          <p className="text-sm text-muted">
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
                {transactions.map((transaction) =>
                  editingId === transaction.id ? (
                    <tr key={transaction.id} className="border-b border-border bg-surface-muted/40">
                      <td colSpan={6} className="px-4 py-4">
                        <form
                          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
                          onSubmit={(event) => void handleSaveEdit(event, transaction)}
                        >
                          <div>
                            <label className="label" htmlFor={`edit-date-${transaction.id}`}>
                              {t('app.transactions.fields.date')}
                            </label>
                            <input
                              id={`edit-date-${transaction.id}`}
                              type="date"
                              required
                              className="input"
                              value={editForm.bookedAt}
                              onChange={(event) =>
                                setEditForm({ ...editForm, bookedAt: event.target.value })
                              }
                            />
                          </div>
                          <div>
                            <label className="label" htmlFor={`edit-amount-${transaction.id}`}>
                              {t('app.transactions.fields.amount')}
                            </label>
                            <input
                              id={`edit-amount-${transaction.id}`}
                              type="text"
                              inputMode="decimal"
                              required
                              className="input"
                              value={editForm.amount}
                              onChange={(event) =>
                                setEditForm({ ...editForm, amount: event.target.value })
                              }
                            />
                          </div>
                          <div>
                            <label className="label" htmlFor={`edit-category-${transaction.id}`}>
                              {t('app.transactions.fields.category')}
                            </label>
                            <input
                              id={`edit-category-${transaction.id}`}
                              type="text"
                              className="input"
                              value={editForm.category}
                              onChange={(event) =>
                                setEditForm({ ...editForm, category: event.target.value })
                              }
                            />
                          </div>
                          <div>
                            <label className="label" htmlFor={`edit-description-${transaction.id}`}>
                              {t('app.transactions.fields.description')}
                            </label>
                            <input
                              id={`edit-description-${transaction.id}`}
                              type="text"
                              className="input"
                              value={editForm.description}
                              onChange={(event) =>
                                setEditForm({ ...editForm, description: event.target.value })
                              }
                            />
                          </div>
                          <div>
                            <label className="label" htmlFor={`edit-counterparty-${transaction.id}`}>
                              {t('app.transactions.fields.counterparty')}
                            </label>
                            <input
                              id={`edit-counterparty-${transaction.id}`}
                              type="text"
                              className="input"
                              value={editForm.counterparty}
                              onChange={(event) =>
                                setEditForm({ ...editForm, counterparty: event.target.value })
                              }
                            />
                          </div>
                          <div className="flex items-end justify-end gap-2">
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              disabled={savingEdit}
                              onClick={() => setEditingId(null)}
                            >
                              {t('app.transactions.cancel')}
                            </button>
                            <button type="submit" className="btn btn-primary btn-sm" disabled={savingEdit}>
                              {savingEdit ? t('app.transactions.saving') : t('app.transactions.save')}
                            </button>
                          </div>
                        </form>
                      </td>
                    </tr>
                  ) : (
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
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            className="icon-button h-8 w-8"
                            disabled={busy}
                            title={t('app.transactions.edit')}
                            aria-label={t('app.transactions.edit')}
                            onClick={() => startEditing(transaction)}
                          >
                            <Pencil className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleDelete(transaction)}
                            className="btn btn-danger btn-sm"
                          >
                            {t('app.transactions.delete')}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>

          {total > PAGE_LIMIT && (
            <div className="flex items-center justify-between gap-3">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={page === 0 || loading}
                onClick={() => setPage((current) => Math.max(0, current - 1))}
              >
                {t('app.transactions.pagination.previous')}
              </button>
              <span className="text-sm text-muted">
                {t('app.transactions.pagination.page', { page: page + 1, pages })}
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={page >= pages - 1 || loading}
                onClick={() => setPage((current) => current + 1)}
              >
                {t('app.transactions.pagination.next')}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
