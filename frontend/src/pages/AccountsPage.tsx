// Account management page: list, create, edit and delete accounts.
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Upload } from 'lucide-react'
import { ACCOUNT_TYPES, api, getErrorMessage } from '../lib/api'
import type { Account, AccountType } from '../lib/api'
import { formatAmount } from '../lib/format'
import { Select } from '../components/ui/Select'
import { SectionNav } from '../components/navigation/SectionNav'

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

export function AccountsPage() {
  const { t } = useTranslation()
  const accountTypeLabel = (type: AccountType): string => t(`profile.accountTypes.${type}`)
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
    const confirmed = window.confirm(t('profile.accounts.deleteConfirm', { name: account.name }))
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
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-foreground">{t('profile.accounts.title')}</h1>
        <SectionNav links={[{ to: '/import', labelKey: 'app.sections.import', icon: Upload }]} />
      </div>

      <form
        className="card mb-8 grid gap-4 p-6 sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
        onSubmit={handleCreate}
      >
        <div className="lg:col-span-2">
          <label className="label" htmlFor="new-name">
            {t('profile.accounts.name')}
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
            {t('profile.accounts.type')}
          </label>
          <Select
            id="new-type"
            value={form.type}
            onChange={(type) => setForm({ ...form, type: type as AccountType })}
            options={ACCOUNT_TYPES.map((type) => ({ value: type, label: accountTypeLabel(type) }))}
          />
        </div>
        <div>
          <label className="label" htmlFor="new-currency">
            {t('profile.accounts.currency')}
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
            {t('profile.accounts.openingBalance')}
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
            {creating ? t('profile.accounts.creating') : t('profile.accounts.createAccount')}
          </button>
        </div>
      </form>

      {error !== null && (
        <p className="alert-danger mb-4" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-muted">{t('profile.accounts.loading')}</p>
      ) : accounts.length === 0 ? (
        <p className="text-muted">{t('profile.accounts.empty')}</p>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-border bg-surface-muted text-xs uppercase text-muted">
              <tr>
                <th className="px-4 py-3">{t('profile.accounts.name')}</th>
                <th className="px-4 py-3">{t('profile.accounts.type')}</th>
                <th className="px-4 py-3">{t('profile.accounts.currency')}</th>
                <th className="px-4 py-3 text-right">{t('profile.accounts.balance')}</th>
                <th className="px-4 py-3">{t('profile.accounts.status')}</th>
                <th className="px-4 py-3 text-right">{t('profile.accounts.actions')}</th>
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
                      <Select
                        className="w-auto px-2 py-1"
                        aria-label={t('profile.accounts.accountTypeAriaLabel')}
                        value={editForm.type}
                        onChange={(type) => setEditForm({ ...editForm, type: type as AccountType })}
                        options={ACCOUNT_TYPES.map((type) => ({
                          value: type,
                          label: accountTypeLabel(type),
                        }))}
                      />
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
                        {t('profile.accounts.archived')}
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
                          {t('profile.accounts.save')}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={cancelEditing}
                          className="btn btn-secondary btn-sm"
                        >
                          {t('profile.accounts.cancel')}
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
                        {account.archived
                          ? t('profile.accounts.archived')
                          : t('profile.accounts.active')}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => startEditing(account)}
                          className="btn btn-secondary btn-sm"
                        >
                          {t('profile.accounts.edit')}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDelete(account)}
                          className="btn btn-danger btn-sm"
                        >
                          {t('profile.accounts.delete')}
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
