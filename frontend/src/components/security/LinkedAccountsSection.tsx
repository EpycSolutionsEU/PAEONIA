// Linked sign-in accounts panel.
//
// Lists the federated identities attached to the account and lets the visitor
// attach a new one. Linking returns to this page with `?linked` or
// `?linkError`, which is surfaced as a short notice.
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router-dom'
import { api, getErrorMessage } from '../../lib/api'
import type { LinkedIdentity, LoginProvider } from '../../lib/api'
import { SecuritySection } from './SecuritySection'
import { AuthFeedback } from '../auth/AuthFeedback'

export function LinkedAccountsSection() {
  const { t } = useTranslation()
  const [searchParams, setSearchParams] = useSearchParams()
  const [identities, setIdentities] = useState<LinkedIdentity[]>([])
  const [providers, setProviders] = useState<LoginProvider[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [busySlug, setBusySlug] = useState<string | null>(null)
  // The outcome of a linking round-trip, captured once while the page mounts.
  const [outcome] = useState(() => ({
    linked: searchParams.get('linked'),
    linkError: searchParams.get('linkError'),
  }))

  const load = useCallback((): Promise<void> => {
    return Promise.all([api.listIdentities(), api.listLoginProviders()])
      .then(([identityResult, providerResult]) => {
        setIdentities(identityResult.identities)
        setProviders(providerResult.providers)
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

  // Drop the linking markers from the address bar once they have been read.
  useEffect(() => {
    if (outcome.linked !== null || outcome.linkError !== null) {
      setSearchParams({}, { replace: true })
    }
  }, [outcome, setSearchParams])

  const providerName =
    outcome.linked === null
      ? null
      : providers.find((provider) => provider.slug === outcome.linked)?.displayName ??
        outcome.linked
  const linkNotice =
    providerName === null ? null : t('security.linkedAccounts.linked', { provider: providerName })
  const linkErrorMessages: Record<string, string> = {
    link_failed: t('security.linkedAccounts.errors.linkFailed'),
    provider_error: t('security.linkedAccounts.errors.providerError'),
    provider_unavailable: t('security.linkedAccounts.errors.providerUnavailable'),
  }
  const linkError =
    outcome.linkError === null
      ? null
      : linkErrorMessages[outcome.linkError] ?? t('security.linkedAccounts.errors.generic')

  function formatDate(value: string | null): string {
    if (value === null) return t('security.linkedAccounts.never')
    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString()
  }

  async function handleUnlink(identity: LinkedIdentity): Promise<void> {
    const confirmed = window.confirm(
      t('security.linkedAccounts.unlinkConfirm', { provider: identity.providerName }),
    )
    if (!confirmed) return
    setError(null)
    setBusyId(identity.id)
    try {
      await api.unlinkIdentity(identity.id)
      setIdentities((current) => current.filter((entry) => entry.id !== identity.id))
    } catch (cause) {
      setError(getErrorMessage(cause))
    } finally {
      setBusyId(null)
    }
  }

  async function handleLink(slug: string): Promise<void> {
    setError(null)
    setBusySlug(slug)
    try {
      const { authorizationUrl } = await api.startIdentityLink(slug)
      window.location.assign(authorizationUrl)
    } catch (cause) {
      setError(getErrorMessage(cause))
      setBusySlug(null)
    }
  }

  const linkedSlugs = new Set(identities.map((identity) => identity.providerSlug))
  const available = providers.filter((provider) => !linkedSlugs.has(provider.slug))
  const activeError = error ?? linkError

  return (
    <SecuritySection
      title={t('security.linkedAccounts.title')}
      description={t('security.linkedAccounts.description')}
    >
      <div className="space-y-4">
        {linkNotice !== null && <AuthFeedback variant="success">{linkNotice}</AuthFeedback>}
        {activeError !== null && <AuthFeedback variant="error">{activeError}</AuthFeedback>}

        {loading ? (
          <p className="text-sm text-muted">{t('security.linkedAccounts.loading')}</p>
        ) : identities.length === 0 ? (
          <p className="text-sm text-muted">{t('security.linkedAccounts.empty')}</p>
        ) : (
          <ul className="divide-y divide-border rounded-lg border border-border">
            {identities.map((identity) => (
              <li
                key={identity.id}
                className="flex flex-wrap items-center justify-between gap-3 p-3"
              >
                <div className="space-y-0.5">
                  <p className="text-sm font-medium text-foreground">{identity.providerName}</p>
                  <p className="text-xs text-muted">
                    {(identity.email ?? t('security.linkedAccounts.noEmailShared')) +
                      ' · ' +
                      t('security.linkedAccounts.lastUsed', {
                        date: formatDate(identity.lastLoginAt),
                      })}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-danger btn-sm"
                  disabled={busyId === identity.id}
                  onClick={() => void handleUnlink(identity)}
                >
                  {t('security.linkedAccounts.unlink')}
                </button>
              </li>
            ))}
          </ul>
        )}

        {!loading && available.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {available.map((provider) => (
              <button
                key={provider.slug}
                type="button"
                className="btn btn-secondary btn-sm"
                disabled={busySlug !== null}
                onClick={() => void handleLink(provider.slug)}
              >
                {busySlug === provider.slug
                  ? t('security.linkedAccounts.redirecting')
                  : t('security.linkedAccounts.link', { provider: provider.displayName })}
              </button>
            ))}
          </div>
        )}
      </div>
    </SecuritySection>
  )
}
