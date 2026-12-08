// Administration of user accounts and their role assignments.
//
// Administrators search for an account and grant or revoke roles. The backend
// prevents removing the last administrator, so the UI does not need to.
import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { api, getErrorMessage } from '../../lib/api'
import type { AdminRole, AdminUser } from '../../lib/api'

export function AdminUsersPage() {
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
    <div>
      <form className="mb-6 flex gap-2" onSubmit={handleSearch}>
        <input
          className="input max-w-sm"
          type="search"
          placeholder="Search by email or name"
          aria-label="Search users"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <button type="submit" className="btn btn-secondary" disabled={busy}>
          Search
        </button>
      </form>

      {error !== null && (
        <p className="alert-danger mb-4" role="alert">
          {error}
        </p>
      )}

      {loading ? (
        <p className="text-muted">Loading users…</p>
      ) : users.length === 0 ? (
        <p className="text-muted">No users found.</p>
      ) : (
        <div className="space-y-4">
          {users.map((user) => (
            <article key={user.id} className="card p-5">
              <header className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-foreground">{user.email}</h2>
                  <p className="text-sm text-muted">
                    {user.displayName ?? 'No display name'} ·{' '}
                    {user.emailVerified ? 'Email verified' : 'Email unverified'}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    className="input w-auto"
                    aria-label={`Role to grant to ${user.email}`}
                    value={pendingRole[user.id] ?? roles[0]?.key ?? ''}
                    onChange={(event) =>
                      setPendingRole({ ...pendingRole, [user.id]: event.target.value })
                    }
                  >
                    {roles.map((role) => (
                      <option key={role.id} value={role.key}>
                        {role.name}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={busy || roles.length === 0}
                    onClick={() => void handleGrant(user)}
                  >
                    Grant
                  </button>
                </div>
              </header>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {user.roles.length === 0 ? (
                  <span className="text-xs text-subtle">No roles</span>
                ) : (
                  user.roles.map((role) => (
                    <span key={role.id} className="badge badge-neutral gap-2">
                      {role.name}
                      <button
                        type="button"
                        className="text-muted hover:text-danger"
                        aria-label={`Revoke ${role.name} from ${user.email}`}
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
    </div>
  )
}
