// Account management page: list, create, edit and delete accounts.
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ACCOUNT_TYPES, api, getErrorMessage } from '../lib/api'
import type { Account, AccountType } from '../lib/api'
import { formatAmount } from '../lib/format'

interface CreateFormState {
  name: string
  type: AccountType
  currency: string
  openingBalance: string
}

interface EditFormState {
  name: string
  type: AccountType
  currency: string
  archived: boolean
}

const INITIAL_CREATE_FORM: CreateFormState = {
  name: '',
  type: 'checking',
  currency: 'EUR',
  openingBalance: '0.00',
}

function accountTypeLabel(type: AccountType): string {
  return type.charAt(0).toUpperCase() + type.slice(1)
}

export function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [form, setForm] = useState<CreateFormState>(INITIAL_CREATE_FORM)
  const [creating, setCreating] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editForm, setEditForm] = useState<EditFormState | null>(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback((): Promise<void> => {
    return api
      .listAccounts()
      .then((result) => {
        setAccounts(result.accounts)
        setError(null)
      })
      .catch((cause: unknown) => {
        setError(getErrorMessage(cause))
      })
      .finally(() => {
        setLoading(false)
      })
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function handleCreate(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    setError(null)
    setCreating(true)
    try {
      const currency = form.currency.trim().toUpperCase()
      await api.createAccount({
        name: form.name.trim(),
        type: form.type,
        currency: currency.length > 0 ? currency : 'EUR',
        openingBalance: form.openingBalance.trim().length > 0 ? form.openingBalance.trim() : '0.00',
      })
      setForm(INITIAL_CREATE_FORM)
      await load()
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setCreating(false)
    }
  }

  function startEditing(account: Account): void {
    setEditingId(account.id)
    setEditForm({
      name: account.name,
      type: account.type,
      currency: account.currency,
      archived: account.archived,
    })
  }

  function cancelEditing(): void {
    setEditingId(null)
    setEditForm(null)
  }

  async function saveEdit(id: string): Promise<void> {
    if (editForm === null) return
    setError(null)
    setBusy(true)
    try {
      await api.updateAccount(id, {
        name: editForm.name.trim(),
        type: editForm.type,
        currency: editForm.currency.trim().toUpperCase(),
        archived: editForm.archived,
      })
      cancelEditing()
      await load()
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(account: Account): Promise<void> {
    const confirmed = window.confirm(`Delete account "${account.name}"? This cannot be undone.`)
    if (!confirmed) return
    setError(null)
    setBusy(true)
    try {
      await api.deleteAccount(account.id)
      await load()
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <h1 className="mb-6 text-2xl font-semibold text-foreground">Accounts</h1>

      <form
        className="card mb-8 grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
        onSubmit={handleCreate}
      >
        <div className="lg:col-span-2">
          <label className="label" htmlFor="new-name">
            Name
          </label>
          <input
            id="new-name"
            type="text"
            required
            value={form.name}
            onChange={(event) => setForm({ ...form, name: event.target.value })}
            className="input"
          />
        </div>
        <div>
          <label className="label" htmlFor="new-type">
            Type
          </label>
          <select
            id="new-type"
            value={form.type}
            onChange={(event) => setForm({ ...form, type: event.target.value as AccountType })}
            className="input"
          >
            {ACCOUNT_TYPES.map((type) => (
              <option key={type} value={type}>
                {accountTypeLabel(type)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="new-currency">
            Currency
          </label>
          <input
            id="new-currency"
            type="text"
            maxLength={3}
            value={form.currency}
            onChange={(event) => setForm({ ...form, currency: event.target.value })}
            className="input uppercase"
          />
        </div>
        <div>
          <label className="label" htmlFor="new-opening-balance">
            Opening balance
          </label>
          <input
            id="new-opening-balance"
            type="text"
            inputMode="decimal"
            value={form.openingBalance}
            onChange={(event) => setForm({ ...form, openingBalance: event.target.value })}
            className="input"
          />
        </div>
        <div className="lg:col-span-5">
          <button type="submit" disabled={creating} className="btn btn-primary">
            {creating ? 'Creating...' : 'Create account'}
          </button>
        </div>
      </form>

      {error !== null && (
        <p className="alert-danger mb-4" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-muted">Loading accounts...</p>
      ) : accounts.length === 0 ? (
        <p className="text-muted">No accounts yet. Create your first account above.</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-surface-muted text-xs uppercase text-muted">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Currency</th>
                <th className="px-4 py-3 text-right">Balance</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {accounts.map((account) =>
                editingId === account.id && editForm !== null ? (
                  <tr key={account.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-2">
                      <input
                        type="text"
                        value={editForm.name}
                        onChange={(event) => setEditForm({ ...editForm, name: event.target.value })}
                        className="input px-2 py-1"
                      />
                    </td>
                    <td className="px-4 py-2">
                      <select
                        value={editForm.type}
                        onChange={(event) =>
                          setEditForm({ ...editForm, type: event.target.value as AccountType })
                        }
                        className="input w-auto px-2 py-1"
                      >
                        {ACCOUNT_TYPES.map((type) => (
                          <option key={type} value={type}>
                            {accountTypeLabel(type)}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-2">
                      <input
                        type="text"
                        maxLength={3}
                        value={editForm.currency}
                        onChange={(event) =>
                          setEditForm({ ...editForm, currency: event.target.value })
                        }
                        className="input w-20 px-2 py-1 uppercase"
                      />
                    </td>
                    <td className="px-4 py-2 text-right text-foreground">
                      {formatAmount(account.balance, account.currency)}
                    </td>
                    <td className="px-4 py-2">
                      <label className="flex items-center gap-2 text-foreground">
                        <input
                          type="checkbox"
                          className="accent-primary"
                          checked={editForm.archived}
                          onChange={(event) =>
                            setEditForm({ ...editForm, archived: event.target.checked })
                          }
                        />
                        Archived
                      </label>
                    </td>
                    <td className="px-4 py-2 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void saveEdit(account.id)}
                          className="btn btn-primary btn-sm"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={cancelEditing}
                          className="btn btn-secondary btn-sm"
                        >
                          Cancel
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : (
                  <tr key={account.id} className="border-b border-border last:border-0">
                    <td className="px-4 py-3 font-medium text-foreground">{account.name}</td>
                    <td className="px-4 py-3 text-muted">{accountTypeLabel(account.type)}</td>
                    <td className="px-4 py-3 text-muted">{account.currency}</td>
                    <td className="px-4 py-3 text-right text-foreground">
                      {formatAmount(account.balance, account.currency)}
                    </td>
                    <td className="px-4 py-3">
                      <span className={`badge ${account.archived ? 'badge-neutral' : 'badge-success'}`}>
                        {account.archived ? 'Archived' : 'Active'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => startEditing(account)}
                          className="btn btn-secondary btn-sm"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDelete(account)}
                          className="btn btn-danger btn-sm"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
