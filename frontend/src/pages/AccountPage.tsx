// Account settings: personal profile and cloud preferences.
//
// These are the values captured during registration and stay editable here at
// any time. Cloud preferences never pretend that synchronisation exists.
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ShieldCheck } from 'lucide-react'
import { api, getErrorMessage } from '../lib/api'
import type { CloudPreferences, ProfileOverview } from '../lib/api'
import { useSession } from '../session/SessionContext'
import { AuthFeedback } from '../components/auth/AuthFeedback'
import { Panel, PanelSkeleton } from '../components/dashboard/Panel'
import { ProfileFields } from '../components/account/ProfileFields'
import type { ProfileFormValues } from '../components/account/ProfileFields'
import { CloudPreferenceFields } from '../components/account/CloudPreferenceFields'
import { SectionNav } from '../components/navigation/SectionNav'

const EMPTY_VALUES: ProfileFormValues = {
  displayName: '',
  firstName: '',
  lastName: '',
  country: '',
  currency: '',
  locale: '',
  timezone: '',
}

export function AccountPage() {
  const { t } = useTranslation()
  const { refresh } = useSession()
  const [overview, setOverview] = useState<ProfileOverview | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  const [values, setValues] = useState<ProfileFormValues>(EMPTY_VALUES)
  const [savingProfile, setSavingProfile] = useState(false)
  const [profileStatus, setProfileStatus] = useState<string | null>(null)
  const [profileError, setProfileError] = useState<string | null>(null)

  const [cloud, setCloud] = useState<CloudPreferences>({ syncOptIn: false, multiDeviceSync: false })
  const [savingCloud, setSavingCloud] = useState(false)
  const [cloudStatus, setCloudStatus] = useState<string | null>(null)
  const [cloudError, setCloudError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    api
      .getProfile()
      .then((result) => {
        if (!active) return
        setOverview(result)
        setValues({
          displayName: result.user.displayName ?? '',
          firstName: result.profile.firstName ?? '',
          lastName: result.profile.lastName ?? '',
          country: result.profile.country ?? '',
          currency: result.profile.currency ?? '',
          locale: result.profile.locale ?? '',
          timezone: result.profile.timezone ?? '',
        })
        setCloud(result.cloudPreferences)
      })
      .catch((cause) => {
        if (active) setLoadError(getErrorMessage(cause))
      })
    return () => {
      active = false
    }
  }, [])

  async function handleSaveProfile(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (savingProfile) return
    setProfileError(null)
    setProfileStatus(null)
    setSavingProfile(true)
    try {
      await api.updateProfile({
        displayName: values.displayName.trim().length > 0 ? values.displayName.trim() : null,
        firstName: values.firstName.trim().length > 0 ? values.firstName.trim() : null,
        lastName: values.lastName.trim().length > 0 ? values.lastName.trim() : null,
        country: values.country.length > 0 ? values.country : null,
        currency: values.currency.length > 0 ? values.currency : null,
        locale: values.locale.length > 0 ? values.locale : null,
        timezone: values.timezone.trim().length > 0 ? values.timezone.trim() : null,
      })
      setProfileStatus(t('profile.page.profileSaved'))
      await refresh()
    } catch (cause) {
      setProfileError(getErrorMessage(cause))
    } finally {
      setSavingProfile(false)
    }
  }

  async function handleSaveCloud(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (savingCloud) return
    setCloudError(null)
    setCloudStatus(null)
    setSavingCloud(true)
    try {
      const result = await api.updateCloudPreferences(cloud)
      setCloud(result.cloudPreferences)
      setCloudStatus(t('profile.page.cloudSaved'))
    } catch (cause) {
      setCloudError(getErrorMessage(cause))
    } finally {
      setSavingCloud(false)
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            {t('profile.page.title')}
          </h1>
          <p className="mt-1.5 text-sm text-muted">{t('profile.page.subtitle')}</p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <SectionNav
            links={[{ to: '/security', labelKey: 'app.sections.security', icon: ShieldCheck }]}
          />
        </div>
      </header>

      {loadError !== null ? (
        <p className="alert-danger" role="alert">
          {loadError}
        </p>
      ) : (
        <>
          <Panel
            title={t('profile.page.profileSectionTitle')}
            description={t('profile.page.profileSectionDescription')}
          >
            {overview === null ? (
              <PanelSkeleton rows={4} />
            ) : (
              <form className="space-y-4" onSubmit={handleSaveProfile} noValidate>
                <ProfileFields
                  values={values}
                  onChange={(patch) => setValues((prev) => ({ ...prev, ...patch }))}
                />
                {profileError !== null && (
                  <AuthFeedback variant="error">{profileError}</AuthFeedback>
                )}
                {profileStatus !== null && (
                  <AuthFeedback variant="success">{profileStatus}</AuthFeedback>
                )}
                <div className="flex justify-end">
                  <button type="submit" className="btn btn-primary" disabled={savingProfile}>
                    {savingProfile ? t('profile.page.saving') : t('profile.page.saveProfile')}
                  </button>
                </div>
              </form>
            )}
          </Panel>

          <Panel
            title={t('profile.page.cloudSectionTitle')}
            description={t('profile.page.cloudSectionDescription')}
          >
            {overview === null ? (
              <PanelSkeleton rows={3} />
            ) : (
              <form className="space-y-4" onSubmit={handleSaveCloud} noValidate>
                <CloudPreferenceFields
                  values={cloud}
                  onChange={(patch) => setCloud((prev) => ({ ...prev, ...patch }))}
                  available={overview.cloudSyncAvailable}
                />
                {cloudError !== null && <AuthFeedback variant="error">{cloudError}</AuthFeedback>}
                {cloudStatus !== null && (
                  <AuthFeedback variant="success">{cloudStatus}</AuthFeedback>
                )}
                <div className="flex justify-end">
                  <button type="submit" className="btn btn-primary" disabled={savingCloud}>
                    {savingCloud ? t('profile.page.saving') : t('profile.page.savePreferences')}
                  </button>
                </div>
              </form>
            )}
          </Panel>
        </>
      )}
    </div>
  )
}
