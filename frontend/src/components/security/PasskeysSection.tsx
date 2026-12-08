// Passkeys (WebAuthn) panel: list, add, rename and remove credentials.
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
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

export function PasskeysSection() {
  const { t } = useTranslation()
  const supported = webAuthnSupported()
  const [passkeys, setPasskeys] = useState<Passkey[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [adding, setAdding] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editName, setEditName] = useState('')

  function describe(passkey: Passkey): string {
    const parts: string[] = []
    if (passkey.deviceType === 'singleDevice') parts.push(t('security.passkeys.deviceSingle'))
    else if (passkey.deviceType === 'multiDevice') parts.push(t('security.passkeys.deviceSynced'))
    if (passkey.backedUp) parts.push(t('security.passkeys.backedUp'))
    return parts.join(' · ')
  }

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
    const label = passkey.name ?? t('security.passkeys.thisPasskey')
    if (!window.confirm(t('security.passkeys.removeConfirm', { name: label }))) return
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
      title={t('security.passkeys.title')}
      description={t('security.passkeys.description')}
    >
      <div className="space-y-4">
        {supported ? (
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[12rem] flex-1">
              <AuthInput
                label={t('security.passkeys.name')}
                name="passkeyName"
                placeholder={t('security.passkeys.namePlaceholder')}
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
              {adding ? t('security.passkeys.waiting') : t('security.passkeys.add')}
            </button>
          </div>
        ) : (
          <AuthFeedback variant="info">{t('security.passkeys.unsupported')}</AuthFeedback>
        )}

        {error !== null && <AuthFeedback variant="error">{error}</AuthFeedback>}

        {loading ? (
          <p className="text-sm text-muted">{t('security.passkeys.loading')}</p>
        ) : passkeys.length === 0 ? (
          <p className="text-sm text-muted">{t('security.passkeys.empty')}</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {passkeys.map((passkey) =>
              editingId === passkey.id ? (
                <li key={passkey.id} className="flex flex-wrap items-end gap-2 p-3">
                  <div className="min-w-[12rem] flex-1">
                    <AuthInput
                      label={t('security.passkeys.name')}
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
                    {t('security.actions.save')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setEditingId(null)}
                  >
                    {t('security.actions.cancel')}
                  </button>
                </li>
              ) : (
                <li key={passkey.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium text-foreground">
                      {passkey.name ?? t('security.passkeys.unnamed')}
                    </p>
                    <p className="text-xs text-muted">
                      {describe(passkey) || t('security.passkeys.fallback')}
                      {' · '}
                      {t('security.passkeys.added', { date: formatDate(passkey.createdAt) })}
                      {passkey.lastUsedAt !== null &&
                        ' · ' + t('security.passkeys.lastUsed', { date: formatDate(passkey.lastUsedAt) })}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => startRename(passkey)}
                    >
                      {t('security.actions.rename')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={busyId === passkey.id}
                      onClick={() => void handleDelete(passkey)}
                    >
                      {t('security.passkeys.remove')}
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
