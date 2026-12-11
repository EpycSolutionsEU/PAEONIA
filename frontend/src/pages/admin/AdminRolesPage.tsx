// Administration of roles and their permissions.
//
// A role bundles permission keys; the backend rejects unknown permissions and
// protects the system roles from deletion, so the UI mirrors those rules by
// disabling the delete action for system roles.
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, getErrorMessage } from '../../lib/api'
import type { AdminPermission, AdminRole, CreateRoleInput, UpdateRoleInput } from '../../lib/api'
import { PanelMessage, PanelSkeleton } from '../../components/dashboard/Panel'

interface RoleForm {
  key: string
  name: string
  description: string
  permissions: string[]
}

const EMPTY_FORM: RoleForm = { key: '', name: '', description: '', permissions: [] }

export function AdminRolesPage() {
  const { t } = useTranslation()
  const [roles, setRoles] = useState<AdminRole[]>([])
  const [permissions, setPermissions] = useState<AdminPermission[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState<RoleForm>(EMPTY_FORM)
  const [editingId, setEditingId] = useState<string | null>(null)

  const load = useCallback((): Promise<void> => {
    return Promise.all([api.listRoles(), api.listPermissions()])
      .then(([roleResult, permissionResult]) => {
        setRoles(roleResult.roles)
        setPermissions(permissionResult.permissions)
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

  function startEditing(role: AdminRole): void {
    setEditingId(role.id)
    setError(null)
    setForm({
      key: role.key,
      name: role.name,
      description: role.description ?? '',
      permissions: role.permissions,
    })
  }

  function resetForm(): void {
    setEditingId(null)
    setForm(EMPTY_FORM)
  }

  function togglePermission(key: string): void {
    setForm((current) => {
      const has = current.permissions.includes(key)
      return {
        ...current,
        permissions: has
          ? current.permissions.filter((entry) => entry !== key)
          : [...current.permissions, key],
      }
    })
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (busy) return
    setError(null)
    setBusy(true)
    try {
      if (editingId === null) {
        const input: CreateRoleInput = {
          key: form.key.trim(),
          name: form.name.trim(),
          description: form.description.trim(),
          permissions: form.permissions,
        }
        await api.createRole(input)
      } else {
        const input: UpdateRoleInput = {
          name: form.name.trim(),
          description: form.description.trim(),
          permissions: form.permissions,
        }
        await api.updateRole(editingId, input)
      }
      resetForm()
      await load()
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete(role: AdminRole): Promise<void> {
    const confirmed = window.confirm(t('admin.roles.confirmDelete', { name: role.name }))
    if (!confirmed) return
    setError(null)
    setBusy(true)
    try {
      await api.deleteRole(role.id)
      if (editingId === role.id) resetForm()
      await load()
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
      <section>
        {loading ? (
          <div className="card p-6">
            <PanelSkeleton rows={3} />
          </div>
        ) : roles.length === 0 ? (
          <div className="card p-6">
            <PanelMessage title={t('admin.roles.empty')} />
          </div>
        ) : (
          <div className="space-y-4">
            {roles.map((role) => (
              <article key={role.id} className="card p-5">
                <header className="flex items-start justify-between gap-4">
                  <div>
                    <h2 className="text-base font-semibold text-foreground">
                      {role.name}
                      {role.isSystem && (
                        <span className="badge badge-neutral ml-2">{t('admin.roles.system')}</span>
                      )}
                    </h2>
                    <p className="font-mono text-xs text-muted">{role.key}</p>
                    {role.description !== null && role.description.length > 0 && (
                      <p className="mt-1 text-sm text-muted">{role.description}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => startEditing(role)}
                    >
                      {t('admin.roles.edit')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={busy || role.isSystem}
                      onClick={() => void handleDelete(role)}
                    >
                      {t('admin.roles.delete')}
                    </button>
                  </div>
                </header>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {role.permissions.length === 0 ? (
                    <span className="text-xs text-subtle">{t('admin.roles.noPermissions')}</span>
                  ) : (
                    role.permissions.map((permission) => (
                      <span key={permission} className="badge badge-neutral font-mono">
                        {permission}
                      </span>
                    ))
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      <section>
        <form className="card space-y-4 p-5" onSubmit={handleSubmit}>
          <h2 className="text-sm font-semibold uppercase text-muted">
            {editingId === null ? t('admin.roles.createTitle') : t('admin.roles.editTitle')}
          </h2>
          <div>
            <label className="label" htmlFor="role-key">
              {t('admin.roles.fields.key')}
            </label>
            <input
              id="role-key"
              className="input"
              type="text"
              required
              disabled={editingId !== null}
              placeholder={t('admin.roles.fields.keyPlaceholder')}
              value={form.key}
              onChange={(event) => setForm({ ...form, key: event.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="role-name">
              {t('admin.roles.fields.name')}
            </label>
            <input
              id="role-name"
              className="input"
              type="text"
              required
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
            />
          </div>
          <div>
            <label className="label" htmlFor="role-description">
              {t('admin.roles.fields.description')}
            </label>
            <input
              id="role-description"
              className="input"
              type="text"
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
          </div>
          <fieldset>
            <legend className="label">{t('admin.roles.fields.permissions')}</legend>
            <div className="space-y-2">
              {permissions.map((permission) => (
                <label
                  key={permission.key}
                  className="flex items-start gap-2 text-sm text-foreground"
                >
                  <input
                    type="checkbox"
                    className="mt-0.5 accent-primary"
                    checked={form.permissions.includes(permission.key)}
                    onChange={() => togglePermission(permission.key)}
                  />
                  <span>
                    <span className="font-mono text-xs">{permission.key}</span>
                    {permission.description !== null && (
                      <span className="block text-xs text-muted">{permission.description}</span>
                    )}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {error !== null && (
            <p className="alert-danger" role="alert">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {editingId === null ? t('admin.roles.create') : t('admin.roles.save')}
            </button>
            {editingId !== null && (
              <button
                type="button"
                className="btn btn-secondary"
                disabled={busy}
                onClick={resetForm}
              >
                {t('admin.roles.cancel')}
              </button>
            )}
          </div>
        </form>
      </section>
    </div>
  )
}
