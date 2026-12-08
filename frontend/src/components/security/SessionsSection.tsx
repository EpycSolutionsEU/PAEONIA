// Active sessions and devices panel.
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router-dom'
import { api, getErrorMessage } from '../../lib/api'
import type { SessionDevice } from '../../lib/api'
import { useSession } from '../../session/SessionContext'
import { AuthFeedback } from '../auth/AuthFeedback'
import { AuthInput } from '../auth/AuthInput'
import { SecuritySection } from './SecuritySection'

function formatDate(value: string): string {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
}

export function SessionsSection() {
  const { t } = useTranslation()
  const { logout } = useSession()
  const navigate = useNavigate()
  const [sessions, setSessions] = useState<SessionDevice[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editLabel, setEditLabel] = useState('')

  // Turns a raw user-agent string into a short, human-readable device label.
  function describeDevice(userAgent: string | null): string {
    if (userAgent === null || userAgent.length === 0) return t('security.sessions.devices.unknown')
    if (/iPhone/i.test(userAgent)) return t('security.sessions.devices.iphone')
    if (/iPad/i.test(userAgent)) return t('security.sessions.devices.ipad')
    if (/Android/i.test(userAgent)) return t('security.sessions.devices.android')
    if (/Macintosh|Mac OS X/i.test(userAgent)) return t('security.sessions.devices.mac')
    if (/Windows/i.test(userAgent)) return t('security.sessions.devices.windows')
    if (/Linux/i.test(userAgent)) return t('security.sessions.devices.linux')
    return t('security.sessions.devices.unknown')
  }

  async function load(): Promise<void> {
    const result = await api.listSessions()
    setSessions(result.sessions)
  }

  useEffect(() => {
    let active = true
    api
      .listSessions()
      .then((result) => {
        if (active) setSessions(result.sessions)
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

  async function revokeOthers(): Promise<void> {
    if (busy) return
    setError(null)
    setBusy(true)
    try {
      await api.revokeOtherSessions()
      await load()
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusy(false)
    }
  }

  async function revokeOne(session: SessionDevice): Promise<void> {
    if (!window.confirm(t('security.sessions.signOutOneConfirm'))) return
    setError(null)
    setBusyId(session.id)
    try {
      await api.revokeSession(session.id)
      setSessions((current) => current.filter((item) => item.id !== session.id))
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusyId(null)
    }
  }

  async function signOutEverywhere(): Promise<void> {
    if (!window.confirm(t('security.sessions.signOutEverywhereConfirm'))) return
    setError(null)
    setBusy(true)
    try {
      await api.logoutAll()
    } catch (cause) {
      setError(getErrorMessage(cause))
      setBusy(false)
      return
    }
    await logout()
    navigate('/login', { replace: true })
  }

  function startRename(session: SessionDevice): void {
    setEditingId(session.id)
    setEditLabel(session.label ?? '')
  }

  async function saveRename(id: string): Promise<void> {
    setError(null)
    setBusyId(id)
    try {
      const label = editLabel.trim()
      await api.renameSession(id, label.length > 0 ? label : null)
      setSessions((current) =>
        current.map((item) => (item.id === id ? { ...item, label: label.length > 0 ? label : null } : item)),
      )
      setEditingId(null)
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusyId(null)
    }
  }

  const otherCount = sessions.filter((session) => !session.current).length

  return (
    <SecuritySection
      title={t('security.sessions.title')}
      description={t('security.sessions.description')}
      action={
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={busy || otherCount === 0}
            onClick={() => void revokeOthers()}
          >
            {t('security.sessions.signOutOthers')}
          </button>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            disabled={busy}
            onClick={() => void signOutEverywhere()}
          >
            {t('security.sessions.signOutEverywhere')}
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        {error !== null && <AuthFeedback variant="error">{error}</AuthFeedback>}

        {loading ? (
          <p className="text-sm text-muted">{t('security.sessions.loading')}</p>
        ) : sessions.length === 0 ? (
          <p className="text-sm text-muted">{t('security.sessions.empty')}</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {sessions.map((session) =>
              editingId === session.id ? (
                <li key={session.id} className="flex flex-wrap items-end gap-2 p-3">
                  <div className="min-w-[12rem] flex-1">
                    <AuthInput
                      label={t('security.sessions.deviceName')}
                      name={`label-${session.id}`}
                      autoFocus
                      value={editLabel}
                      onChange={(event) => setEditLabel(event.target.value)}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={busyId === session.id}
                    onClick={() => void saveRename(session.id)}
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
                <li key={session.id} className="flex flex-wrap items-center justify-between gap-3 p-3">
                  <div className="space-y-0.5">
                    <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                      {session.label ?? describeDevice(session.userAgent)}
                      {session.current && (
                        <span className="badge badge-success">
                          {t('security.sessions.thisDevice')}
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-muted">
                      {(session.ipAddress ?? t('security.sessions.unknownIp')) +
                        ' · ' +
                        t('security.sessions.lastActive', {
                          date: formatDate(session.lastSeenAt),
                        })}
                    </p>
                    <p className="text-xs text-subtle">
                      {t('security.sessions.started', { date: formatDate(session.createdAt) })}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => startRename(session)}
                    >
                      {t('security.actions.rename')}
                    </button>
                    <button
                      type="button"
                      className="btn btn-danger btn-sm"
                      disabled={session.current || busyId === session.id}
                      onClick={() => void revokeOne(session)}
                    >
                      {t('security.sessions.signOut')}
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
