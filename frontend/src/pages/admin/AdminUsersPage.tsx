// Administration of user accounts and their role assignments.
//
// Administrators search for an account and grant or revoke roles. The backend
// prevents removing the last administrator, so the UI does not need to. The
// list sits in a panel with the search in its header, so the page shares one
// surface with the other administration views.
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { api, getErrorMessage } from '../../lib/api'
import type { AdminRole, AdminUser } from '../../lib/api'
import { Select } from '../../components/ui/Select'
import { Panel, PanelMessage, PanelSkeleton } from '../../components/dashboard/Panel'

export function AdminUsersPage() {
  const { t } = useTranslation()
  const [users, setUsers] = useState<AdminUser[]>([])
  const [roles, setRoles] = useState<AdminRole[]>([])
  const [search, setSearch] = useState('')
  const [applied, setApplied] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [pendingRole, setPendingRole] = useState<Record<string, string>>({})

  const loadUsers = useCallback((term: string): Promise<void> => {
    return api
      .listAdminUsers(term.length > 0 ? term : undefined)
      .then((result) => {
        setUsers(result.users)
        setError(null)
      })
      .catch((cause: unknown) => {
        setError(getErrorMessage(cause))
      })
      .finally(() => {
        setLoading(false)
      })
  }, [])

  const loadRoles = useCallback((): Promise<void> => {
    return api
      .listRoles()
      .then((result) => {
        setRoles(result.roles)
      })
      .catch((cause: unknown) => {
        setError(getErrorMessage(cause))
      })
  }, [])

  useEffect(() => {
    void loadUsers('')
    void loadRoles()
  }, [loadUsers, loadRoles])

  function handleSearch(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    const term = search.trim()
    setApplied(term)
    setLoading(true)
    void loadUsers(term)
  }

  async function handleGrant(user: AdminUser): Promise<void> {
    const roleKey = pendingRole[user.id] ?? roles[0]?.key ?? ''
    if (roleKey.length === 0) return
    setError(null)
    setBusy(true)
    try {
      await api.grantRole(user.id, roleKey)
      await loadUsers(applied)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  async function handleRevoke(user: AdminUser, roleId: string): Promise<void> {
    setError(null)
    setBusy(true)
    try {
      await api.revokeRole(user.id, roleId)
      await loadUsers(applied)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      {error !== null && (
        <p className="alert-danger" role="alert">
          {error}
        </p>
      )}

      <Panel
        title={t('admin.users.listTitle')}
        description={t('admin.users.listDescription')}
        action={
          <form className="flex gap-2" onSubmit={handleSearch}>
            <input
              className="input w-56"
              type="search"
              placeholder={t('admin.users.searchPlaceholder')}
              aria-label={t('admin.users.searchAriaLabel')}
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
            <button type="submit" className="btn btn-secondary btn-sm" disabled={busy}>
              {t('admin.users.search')}
            </button>
          </form>
        }
      >
        {loading ? (
          <PanelSkeleton rows={3} />
        ) : users.length === 0 ? (
          <PanelMessage title={t('admin.users.empty')} />
        ) : (
          <div className="space-y-3">
            {users.map((user) => (
              <article
                key={user.id}
                className="rounded-xl border border-border bg-surface-elevated p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-foreground">{user.email}</h3>
                    <p className="text-sm text-muted">
                      {user.displayName ?? t('admin.users.noDisplayName')} ·{' '}
                      {user.emailVerified
                        ? t('admin.users.emailVerified')
                        : t('admin.users.emailUnverified')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Select
                      className="w-auto"
                      aria-label={t('admin.users.roleToGrantAriaLabel', { email: user.email })}
                      value={pendingRole[user.id] ?? roles[0]?.key ?? ''}
                      onChange={(value) => setPendingRole({ ...pendingRole, [user.id]: value })}
                      options={roles.map((role) => ({ value: role.key, label: role.name }))}
                    />
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={busy || roles.length === 0}
                      onClick={() => void handleGrant(user)}
                    >
                      {t('admin.users.grant')}
                    </button>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {user.roles.length === 0 ? (
                    <span className="text-xs text-subtle">{t('admin.users.noRoles')}</span>
                  ) : (
                    user.roles.map((role) => (
                      <span key={role.id} className="badge badge-neutral gap-2">
                        {role.name}
                        <button
                          type="button"
                          className="text-muted hover:text-danger"
                          aria-label={t('admin.users.revokeAriaLabel', {
                            role: role.name,
                            email: user.email,
                          })}
                          disabled={busy}
                          onClick={() => void handleRevoke(user, role.id)}
                        >
                          ×
                        </button>
                      </span>
                    ))
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </Panel>
    </div>
  )
}
