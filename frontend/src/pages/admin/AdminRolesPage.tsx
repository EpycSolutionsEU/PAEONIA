// Administration of roles and their permissions.
//
// A role bundles permission keys; the backend rejects unknown permissions and
// protects the system roles from deletion, so the UI mirrors those rules by
// disabling the delete action for system roles. Creating and editing happen in
// a dialog, so the list always has the full width of the page.
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Plus } from 'lucide-react'
import { api, getErrorMessage } from '../../lib/api'
import type { AdminPermission, AdminRole, CreateRoleInput, UpdateRoleInput } from '../../lib/api'
import { Panel, PanelMessage, PanelSkeleton } from '../../components/dashboard/Panel'
import { Dialog } from '../../components/ui/Dialog'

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
  // `null` keeps the dialog closed; an id edits that role, while an empty
  // string opens the dialog for a new role.
  const [dialogFor, setDialogFor] = useState<string | null>(null)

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

  const editing = dialogFor === null ? null : roles.find((role) => role.id === dialogFor) ?? null

  async function handleSubmit(form: RoleForm): Promise<void> {
    if (busy) return
    setError(null)
    setBusy(true)
    try {
      if (editing === null) {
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
        await api.updateRole(editing.id, input)
      }
      setDialogFor(null)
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
      await load()
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      {error !== null && dialogFor === null && (
        <p className="alert-danger" role="alert">
          {error}
        </p>
      )}

      <Panel
        title={t('admin.roles.listTitle')}
        description={t('admin.roles.listDescription')}
        action={
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setDialogFor('')}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t('admin.roles.add')}
          </button>
        }
      >
        {loading ? (
          <PanelSkeleton rows={3} />
        ) : roles.length === 0 ? (
          <PanelMessage title={t('admin.roles.empty')} />
        ) : (
          <div className="space-y-3">
            {roles.map((role) => (
              <article
                key={role.id}
                className="rounded-xl border border-border bg-surface-elevated p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-foreground">
                      {role.name}
                      {role.isSystem && (
                        <span className="badge badge-neutral ml-2">{t('admin.roles.system')}</span>
                      )}
                    </h3>
                    <p className="font-mono text-xs text-muted">{role.key}</p>
                    {role.description !== null && role.description.length > 0 && (
                      <p className="mt-1 text-sm text-muted">{role.description}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setDialogFor(role.id)}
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
                </div>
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
      </Panel>

      {dialogFor !== null && (
        <RoleDialog
          role={editing}
          permissions={permissions}
          busy={busy}
          error={error}
          onClose={() => {
            setDialogFor(null)
            setError(null)
          }}
          onSubmit={handleSubmit}
        />
      )}
    </div>
  )
}

// The create/edit form, shown in a dialog. It owns its own field state so the
// list page stays free of form details.
function RoleDialog({
  role,
  permissions,
  busy,
  error,
  onClose,
  onSubmit,
}: {
  role: AdminRole | null
  permissions: AdminPermission[]
  busy: boolean
  error: string | null
  onClose: () => void
  onSubmit: (form: RoleForm) => Promise<void>
}) {
  const { t } = useTranslation()
  const [form, setForm] = useState<RoleForm>(
    role === null
      ? EMPTY_FORM
      : {
          key: role.key,
          name: role.name,
          description: role.description ?? '',
          permissions: role.permissions,
        },
  )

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

  function submit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    void onSubmit(form)
  }

  return (
    <Dialog
      title={role === null ? t('admin.roles.createTitle') : t('admin.roles.editTitle')}
      onClose={onClose}
      size="lg"
    >
      <form className="space-y-4" onSubmit={submit}>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="role-key">
              {t('admin.roles.fields.key')}
            </label>
            <input
              id="role-key"
              className="input font-mono"
              type="text"
              required
              disabled={role !== null}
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
          <div className="grid gap-2 sm:grid-cols-2">
            {permissions.map((permission) => (
              <label
                key={permission.key}
                className="flex items-start gap-2 rounded-lg border border-border bg-surface-elevated p-3 text-sm text-foreground"
              >
                <input
                  type="checkbox"
                  className="mt-0.5 accent-primary"
                  checked={form.permissions.includes(permission.key)}
                  onChange={() => togglePermission(permission.key)}
                />
                <span className="min-w-0">
                  <span className="block font-mono text-xs">{permission.key}</span>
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
        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={onClose}>
            {t('admin.roles.cancel')}
          </button>
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {role === null ? t('admin.roles.create') : t('admin.roles.save')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
