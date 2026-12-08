// Passkeys (WebAuthn) panel: list, add, rename and remove credentials.
import { useEffect, useState } from 'react'
import { api, getErrorMessage } from '../../lib/api'
import type { Passkey } from '../../lib/api'
import { addPasskey, webAuthnSupported } from '../../lib/passkeys'
import { AuthFeedback } from '../auth/AuthFeedback'
import { AuthInput } from '../auth/AuthInput'
import { SecuritySection } from './SecuritySection'

function formatDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

function describe(passkey: Passkey): string {
  const parts: string[] = []
  if (passkey.deviceType === 'singleDevice') parts.push('Single device')
  else if (passkey.deviceType === 'multiDevice') parts.push('Synced')
  if (passkey.backedUp) parts.push('Backed up')
  return parts.join(' · ')
}

export function PasskeysSection() {
  const supported = webAuthnSupported()
  const [passkeys, setPasskeys] = useState<Passkey[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [adding, setAdding] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')

  useEffect(() => {
    let active = true
    api
      .listPasskeys()
      .then((result) => {
        if (active) setPasskeys(result.passkeys)
      })
      .catch((cause: unknown) => {
        if (active) setError(getErrorMessage(cause))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function handleAdd(): Promise<void> {
    if (adding) return
    setError(null)
    setAdding(true)
    try {
      const trimmed = name.trim()
      const list = await addPasskey(trimmed.length > 0 ? trimmed : undefined)
      setPasskeys(list)
      setName('')
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setAdding(false)
    }
  }

  function startRename(passkey: Passkey): void {
    setEditingId(passkey.id)
    setEditName(passkey.name ?? '')
  }

  async function saveRename(id: string): Promise<void> {
    if (editName.trim().length === 0) return
    setError(null)
    setBusyId(id)
    try {
      await api.renamePasskey(id, editName.trim())
      setPasskeys((current) =>
        current.map((item) => (item.id === id ? { ...item, name: editName.trim() } : item)),
      )
      setEditingId(null)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusyId(null)
    }
  }

  async function handleDelete(passkey: Passkey): Promise<void> {
    const label = passkey.name ?? 'this passkey'
    if (!window.confirm(`Remove ${label}? You will no longer be able to sign in with it.`)) return
    setError(null)
    setBusyId(passkey.id)
    try {
      await api.deletePasskey(passkey.id)
      setPasskeys((current) => current.filter((item) => item.id !== passkey.id))
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusyId(null)
    }
  }

  return (
    <SecuritySection
      title="Passkeys"
      description="Sign in without a password using the biometrics or security key on your device."
    >
      <div className="space-y-4">
        {supported ? (
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[12rem] flex-1">
              <AuthInput
                label="Passkey name"
                name="passkeyName"
                placeholder="e.g. MacBook Pro"
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
            <button
              type="button"
              className="btn btn-primary"
              disabled={adding}
              onClick={() => void handleAdd()}
            >
              {adding ? 'Waiting for your device…' : 'Add a passkey'}
            </button>
          </div>
        ) : (
          <AuthFeedback variant="info">
            This browser does not support passkeys, so they cannot be used here.
          </AuthFeedback>
        )}

        {error !== null && <AuthFeedback variant="error">{error}</AuthFeedback>}

        {loading ? (
          <p className="text-sm text-muted">Loading passkeys…</p>
        ) : passkeys.length === 0 ? (
          <p className="text-sm text-muted">No passkeys yet.</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {passkeys.map((passkey) =>
              editingId === passkey.id ? (
                <li key={passkey.id} className="flex flex-wrap items-end gap-2 p-3">
                  <div className="min-w-[12rem] flex-1">
                    <AuthInput
                      label="Passkey name"
                      name={`rename-${passkey.id}`}
                      autoFocus
                      value={editName}
                      onChange={(event) => setEditName(event.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={busyId === passkey.id}
                    onClick={() => void saveRename(passkey.id)}
                  >
                    Save
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setEditingId(null)}
                  >
                    Cancel
                  </button>
                </li>
              ) : (
                <li key={passkey.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium text-foreground">
                      {passkey.name ?? 'Unnamed passkey'}
                    </p>
                    <p className="text-xs text-muted">
                      {describe(passkey) || 'Passkey'}
                      {` · Added ${formatDate(passkey.createdAt)}`}
                      {passkey.lastUsedAt !== null && ` · Last used ${formatDate(passkey.lastUsedAt)}`}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => startRename(passkey)}
                    >
                      Rename
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={busyId === passkey.id}
                      onClick={() => void handleDelete(passkey)}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              ),
            )}
          </ul>
        )}
      </div>
    </SecuritySection>
  )
}
