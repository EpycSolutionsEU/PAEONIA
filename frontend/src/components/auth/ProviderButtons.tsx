// Federated sign-in buttons.
//
// The available providers are loaded from the backend, so the administration
// area controls which buttons appear without a frontend change. Clicking a
// button starts the authorization flow and sends the browser to the provider.
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api, getErrorMessage } from '../../lib/api'
import type { LoginProvider } from '../../lib/api'
import { AuthButton } from './AuthButton'
import { AuthDivider } from './AuthDivider'
import { AuthFeedback } from './AuthFeedback'

interface ProviderButtonsProps {
  // Label shown on the divider above the buttons.
  label?: string
}

export function ProviderButtons({ label }: ProviderButtonsProps) {
  const { t } = useTranslation()
  const [providers, setProviders] = useState<LoginProvider[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busySlug, setBusySlug] = useState<string | null>(null)
  const dividerLabel = label ?? t('auth.provider.divider')

  useEffect(() => {
    let active = true
    api
      .listLoginProviders()
      .then((result) => {
        if (active) setProviders(result.providers)
      })
      .catch(() => {
        // A missing provider list must never block the password form.
        if (active) setProviders([])
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  async function handleStart(slug: string): Promise<void> {
    if (busySlug !== null) return
    setError(null)
    setBusySlug(slug)
    try {
      const { authorizationUrl } = await api.startOAuth(slug)
      window.location.assign(authorizationUrl)
    } catch (cause) {
      setError(getErrorMessage(cause))
      setBusySlug(null)
    }
  }

  if (loading || providers.length === 0) {
    return null
  }

  return (
    <div className="mt-6 space-y-4">
      <AuthDivider label={dividerLabel} />
      {error !== null && <AuthFeedback variant="error">{error}</AuthFeedback>}
      <div className="space-y-2">
        {providers.map((provider) => (
          <AuthButton
            key={provider.slug}
            type="button"
            variant="secondary"
            loading={busySlug === provider.slug}
            onClick={() => void handleStart(provider.slug)}
          >
            {t('auth.provider.continueWith', { provider: provider.displayName })}
          </AuthButton>
        ))}
      </div>
    </div>
  )
}
