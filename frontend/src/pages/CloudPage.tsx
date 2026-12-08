// Cloud: the home for synchronisation once it actually exists.
//
// PAEONIA has no cloud service yet, and this page states that plainly instead
// of showing controls that do nothing. The availability flag comes from the
// backend, so the page flips to a real state on its own the day synchronisation
// ships. The stored preference is only shown, never simulated.
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { CloudOff, LockKeyhole } from 'lucide-react'
import { api, getErrorMessage } from '../lib/api'
import type { ProfileOverview } from '../lib/api'
import { Panel, PanelSkeleton } from '../components/dashboard/Panel'

export function CloudPage() {
  const { t } = useTranslation()
  const [overview, setOverview] = useState<ProfileOverview | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    api
      .getProfile()
      .then((result) => {
        if (active) setOverview(result)
      })
      .catch((cause: unknown) => {
        if (active) setError(getErrorMessage(cause))
      })
    return () => {
      active = false
    }
  }, [])

  const available = overview?.cloudSyncAvailable ?? false

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {t('app.cloud.title')}
        </h1>
        <p className="mt-1.5 text-sm text-muted">{t('app.cloud.subtitle')}</p>
      </header>

      {error !== null ? (
        <Panel title={t('app.cloud.status.title')}>
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        </Panel>
      ) : (
        <>
          <Panel
            title={t('app.cloud.status.title')}
            action={
              <span className={`badge ${available ? 'badge-success' : 'bg-warning/15 text-warning'}`}>
                {available ? t('app.cloud.status.available') : t('app.cloud.status.unavailable')}
              </span>
            }
          >
            {overview === null ? (
              <PanelSkeleton rows={2} />
            ) : (
              <>
                <p className="text-sm text-muted">
                  {available ? t('app.cloud.status.descriptionAvailable') : t('app.cloud.status.descriptionUnavailable')}
                </p>
                <ul className="mt-4 space-y-3 text-sm text-muted">
                  <li className="flex items-start gap-3">
                    <LockKeyhole className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
                    <span>{t('app.cloud.status.localFirst')}</span>
                  </li>
                  <li className="flex items-start gap-3">
                    <CloudOff className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
                    <span>{t('app.cloud.status.noUpload')}</span>
                  </li>
                </ul>
              </>
            )}
          </Panel>

          <Panel
            title={t('app.cloud.preference.title')}
            description={t('app.cloud.preference.description')}
          >
            {overview === null ? (
              <PanelSkeleton rows={2} />
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <p className="text-sm text-foreground">
                  {t('app.cloud.preference.recorded', {
                    state: overview.cloudPreferences.syncOptIn
                      ? t('app.cloud.preference.on')
                      : t('app.cloud.preference.off'),
                  })}
                </p>
                <Link to="/account" className="btn btn-secondary btn-sm">
                  {t('app.cloud.preference.manage')}
                </Link>
              </div>
            )}
          </Panel>
        </>
      )}
    </div>
  )
}
