// Public account creation — a guided, multi-step registration.
//
// Nothing is persisted during the wizard. The visitor collects their sign-in
// details, profile, cloud preference and consent first; the account itself is
// only created at the very end, in a single request. That keeps the promise of
// the flow: there is no account to clean up until the visitor has decided.
import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router-dom'
import { useSession } from '../session/SessionContext'
import { api, getErrorMessage } from '../lib/api'
import type { CloudPreferences } from '../lib/api'
import { isValidEmail, MIN_PASSWORD_LENGTH } from '../lib/validation'
import {
  countryName,
  currencyForCountry,
  detectCountry,
  detectLocale,
  detectTimezone,
} from '../lib/region'
import { AuthLayout } from '../components/auth/AuthLayout'
import { AuthCard } from '../components/auth/AuthCard'
import { AuthInput } from '../components/auth/AuthInput'
import { PasswordInput } from '../components/auth/PasswordInput'
import { PasswordStrength } from '../components/auth/PasswordStrength'
import { AuthButton } from '../components/auth/AuthButton'
import { AuthFeedback } from '../components/auth/AuthFeedback'
import { AuthStatus } from '../components/auth/AuthStatus'
import { RegistrationProgress } from '../components/auth/RegistrationProgress'
import { ProviderButtons } from '../components/auth/ProviderButtons'
import { ProfileFields } from '../components/account/ProfileFields'
import type { ProfileFormValues } from '../components/account/ProfileFields'
import { CloudPreferenceFields } from '../components/account/CloudPreferenceFields'

interface AccountErrors {
  firstName?: string
  email?: string
  password?: string
  confirmPassword?: string
}

const EMPTY_PROFILE_VALUES: ProfileFormValues = {
  displayName: '',
  firstName: '',
  lastName: '',
  country: '',
  currency: '',
  locale: '',
  timezone: '',
}

// Turns a blank field into `undefined` so an intentionally empty value is
// omitted from the request instead of being stored as an empty string.
function optional(value: string): string | undefined {
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

export function RegisterPage() {
  const { user, register } = useSession()
  const navigate = useNavigate()
  const { t } = useTranslation()

  // Step labels and headings follow the active language, so they are rebuilt
  // whenever the translation function changes.
  const stepLabels = useMemo(
    () => [
      t('auth.register.steps.account'),
      t('auth.register.steps.profile'),
      t('auth.register.steps.cloud'),
      t('auth.register.steps.review'),
    ],
    [t],
  )
  const stepHeadings = useMemo(
    () =>
      [
        {
          title: t('auth.register.headings.account.title'),
          description: t('auth.register.headings.account.description'),
        },
        {
          title: t('auth.register.headings.profile.title'),
          description: t('auth.register.headings.profile.description'),
        },
        {
          title: t('auth.register.headings.cloud.title'),
          description: t('auth.register.headings.cloud.description'),
        },
        {
          title: t('auth.register.headings.review.title'),
          description: t('auth.register.headings.review.description'),
        },
      ] as const,
    [t],
  )

  const [step, setStep] = useState(1)
  const [started, setStarted] = useState(false)
  const [resuming, setResuming] = useState(false)
  const [resumeError, setResumeError] = useState<string | null>(null)

  // Step 01 — account credentials and name
  const [firstName, setFirstName] = useState('')
  const [lastName, setLastName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [accountErrors, setAccountErrors] = useState<AccountErrors>({})

  // Step 02 — personal profile (the name comes from step 01)
  const [profile, setProfile] = useState<ProfileFormValues>(EMPTY_PROFILE_VALUES)

  // Step 03 — cloud preferences
  const [cloud, setCloud] = useState<CloudPreferences>({ syncOptIn: false, multiDeviceSync: false })
  const [cloudAvailable, setCloudAvailable] = useState(false)

  // Step 04 — review and consent
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [acceptPrivacy, setAcceptPrivacy] = useState(false)
  const [productUpdates, setProductUpdates] = useState(false)
  const [reviewError, setReviewError] = useState<string | null>(null)
  const [completing, setCompleting] = useState(false)
  const [done, setDone] = useState(false)
  const [emailVerificationSent, setEmailVerificationSent] = useState(false)

  function validateAccount(): AccountErrors {
    const errors: AccountErrors = {}
    if (firstName.trim().length === 0) {
      errors.firstName = t('auth.errors.firstNameRequired')
    }
    if (email.trim().length === 0) {
      errors.email = t('auth.errors.emailRequired')
    } else if (!isValidEmail(email)) {
      errors.email = t('auth.errors.emailInvalid')
    }
    if (password.length === 0) {
      errors.password = t('auth.errors.passwordChoose')
    } else if (password.length < MIN_PASSWORD_LENGTH) {
      errors.password = t('auth.errors.passwordMin', { count: MIN_PASSWORD_LENGTH })
    }
    if (confirmPassword.length === 0) {
      errors.confirmPassword = t('auth.errors.passwordRepeat')
    } else if (confirmPassword !== password) {
      errors.confirmPassword = t('auth.errors.passwordsDoNotMatch')
    }
    return errors
  }

  function handleAccountSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    const errors = validateAccount()
    setAccountErrors(errors)
    if (Object.keys(errors).length > 0) return

    // Carry the name entered here into the profile state and add a sensible
    // device-based guess. Nothing is saved yet — the account is only created at
    // the end of the wizard.
    const trimmedFirst = firstName.trim()
    const trimmedLast = lastName.trim()
    const detectedCountry = detectCountry()
    setProfile({
      firstName: trimmedFirst,
      lastName: trimmedLast,
      displayName: `${trimmedFirst} ${trimmedLast}`.trim(),
      country: detectedCountry ?? '',
      currency: currencyForCountry(detectedCountry) ?? '',
      locale: detectLocale(),
      timezone: detectTimezone(),
    })
    setStarted(true)
    setStep(2)
  }

  async function handleComplete(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault()
    if (completing) return
    if (!acceptTerms || !acceptPrivacy) {
      setReviewError(t('auth.register.review.termsError'))
      return
    }
    setReviewError(null)
    setCompleting(true)
    try {
      if (user !== null) {
        // A signed-in visitor is finishing a setup started earlier: the account
        // already exists, so the data is stored through the authenticated
        // endpoints instead of registering again.
        await api.updateProfile({
          displayName: optional(profile.displayName) ?? null,
          firstName: optional(profile.firstName) ?? null,
          lastName: optional(profile.lastName) ?? null,
          country: optional(profile.country) ?? null,
          currency: optional(profile.currency) ?? null,
          locale: optional(profile.locale) ?? null,
          timezone: optional(profile.timezone) ?? null,
        })
        const updated = await api.updateCloudPreferences(cloud)
        setCloudAvailable(updated.cloudSyncAvailable)
        await api.completeRegistration({
          acceptTerms,
          acceptPrivacy,
          productUpdatesOptIn: productUpdates,
        })
      } else {
        // The account is born here: credentials plus everything gathered along
        // the way arrive together in one request.
        const result = await register({
          email: email.trim(),
          password,
          displayName: optional(profile.displayName),
          firstName: optional(profile.firstName),
          lastName: optional(profile.lastName),
          locale: optional(profile.locale),
          country: optional(profile.country),
          currency: optional(profile.currency),
          timezone: optional(profile.timezone),
          syncOptIn: cloud.syncOptIn,
          multiDeviceSync: cloud.multiDeviceSync,
          acceptTerms,
          acceptPrivacy,
          productUpdatesOptIn: productUpdates,
        })
        setEmailVerificationSent(result.emailVerificationSent)
      }
      setDone(true)
    } catch (cause) {
      setReviewError(getErrorMessage(cause))
    } finally {
      setCompleting(false)
    }
  }

  async function resumeSetup(): Promise<void> {
    if (resuming) return
    setResumeError(null)
    setResuming(true)
    try {
      const overview = await api.getProfile()
      if (overview.registrationCompleted) {
        navigate('/', { replace: true })
        return
      }
      const detectedCountry = detectCountry()
      setProfile({
        displayName: overview.user.displayName ?? '',
        firstName: overview.profile.firstName ?? '',
        lastName: overview.profile.lastName ?? '',
        country: overview.profile.country ?? detectedCountry ?? '',
        currency: overview.profile.currency ?? currencyForCountry(detectedCountry) ?? '',
        locale: overview.profile.locale ?? detectLocale(),
        timezone: overview.profile.timezone ?? detectTimezone(),
      })
      setCloud(overview.cloudPreferences)
      setCloudAvailable(overview.cloudSyncAvailable)
      setStarted(true)
      setStep(2)
    } catch (cause) {
      setResumeError(getErrorMessage(cause))
    } finally {
      setResuming(false)
    }
  }

  // A visitor who is already signed in either finishes an interrupted setup or
  // goes straight to the dashboard — registering again is never offered.
  if (!done && user !== null && !started) {
    return (
      <AuthLayout>
        <AuthCard
          title={t('auth.register.signedIn.title')}
          description={t('auth.register.signedIn.description')}
        >
          <div className="space-y-3">
            {resumeError !== null && <AuthFeedback variant="error">{resumeError}</AuthFeedback>}
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={() => void resumeSetup()}
              disabled={resuming}
            >
              {resuming ? t('auth.register.signedIn.checking') : t('auth.register.signedIn.continueSetup')}
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-block"
              onClick={() => navigate('/', { replace: true })}
            >
              {t('auth.register.goToDashboard')}
            </button>
          </div>
        </AuthCard>
      </AuthLayout>
    )
  }

  if (done) {
    return (
      <AuthLayout>
        <AuthCard title={t('auth.register.done.title')}>
          <AuthStatus
            variant="success"
            title={t('auth.register.done.statusTitle')}
            description={
              emailVerificationSent
                ? t('auth.register.done.statusVerified', { email: email.trim() })
                : t('auth.register.done.statusReady')
            }
          >
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={() => navigate('/', { replace: true })}
            >
              {t('auth.register.goToDashboard')}
            </button>
          </AuthStatus>
        </AuthCard>
      </AuthLayout>
    )
  }

  const heading = stepHeadings[step - 1] ?? stepHeadings[0]

  return (
    <AuthLayout>
      <AuthCard
        title={heading.title}
        description={heading.description}
        footer={
          step === 1 ? (
            <>
              {t('auth.register.footerText')}{' '}
              <Link className="link" to="/login">
                {t('auth.common.signIn')}
              </Link>
            </>
          ) : undefined
        }
      >
        <div className="mb-2">
          <RegistrationProgress
            steps={stepLabels}
            current={step}
            minSelectable={2}
            onSelect={setStep}
          />
        </div>

        {step === 1 && (
          <>
            <form className="space-y-3" onSubmit={handleAccountSubmit} noValidate>
              <div className="grid gap-4 sm:grid-cols-2">
                <AuthInput
                  label={t('auth.fields.firstName')}
                  name="firstName"
                  autoComplete="given-name"
                  required
                  autoFocus
                  maxLength={120}
                  value={firstName}
                  onChange={(event) => setFirstName(event.target.value)}
                  error={accountErrors.firstName}
                />
                <AuthInput
                  label={t('auth.fields.lastName')}
                  name="lastName"
                  autoComplete="family-name"
                  maxLength={120}
                  value={lastName}
                  onChange={(event) => setLastName(event.target.value)}
                  hint={t('auth.common.optional')}
                />
              </div>
              <AuthInput
                label={t('auth.fields.email')}
                type="email"
                name="email"
                autoComplete="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                error={accountErrors.email}
              />
              <div className="grid gap-4 sm:grid-cols-2">
                <PasswordInput
                  label={t('auth.fields.password')}
                  name="password"
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  error={accountErrors.password}
                  hint={t('auth.hints.passwordMin', { count: MIN_PASSWORD_LENGTH })}
                />
                <PasswordInput
                  label={t('auth.fields.confirmPassword')}
                  name="confirmPassword"
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  error={accountErrors.confirmPassword}
                />
              </div>
              <PasswordStrength password={password} />
              <AuthButton>{t('auth.common.continue')}</AuthButton>
            </form>
            <ProviderButtons label={t('auth.provider.dividerSignUp')} />
          </>
        )}

        {step === 2 && (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              setStep(3)
            }}
            noValidate
          >
            <ProfileFields
              values={profile}
              onChange={(patch) => setProfile((prev) => ({ ...prev, ...patch }))}
              showName={false}
            />
            <StepActions onBack={() => setStep(1)} label={t('auth.common.continue')} />
          </form>
        )}

        {step === 3 && (
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              setStep(4)
            }}
            noValidate
          >
            <CloudPreferenceFields
              values={cloud}
              onChange={(patch) => setCloud((prev) => ({ ...prev, ...patch }))}
              available={cloudAvailable}
            />
            <StepActions onBack={() => setStep(2)} label={t('auth.common.continue')} />
          </form>
        )}

        {step === 4 && (
          <form className="space-y-3" onSubmit={handleComplete} noValidate>
            <ReviewSummary email={email.trim()} profile={profile} cloud={cloud} />
            <div className="space-y-2 border-t border-border pt-2.5">
              <ConsentCheckbox
                checked={acceptTerms}
                onChange={setAcceptTerms}
                label={t('auth.register.consent.terms')}
              />
              <ConsentCheckbox
                checked={acceptPrivacy}
                onChange={setAcceptPrivacy}
                label={t('auth.register.consent.privacy')}
              />
              <div className="rounded-lg border border-border bg-surface-muted p-2">
                <p className="mb-1.5 text-xs font-medium uppercase tracking-wide text-subtle">
                  {t('auth.common.optional')}
                </p>
                <ConsentCheckbox
                  checked={productUpdates}
                  onChange={setProductUpdates}
                  label={t('auth.register.consent.productUpdates')}
                />
              </div>
            </div>
            {reviewError !== null && <AuthFeedback variant="error">{reviewError}</AuthFeedback>}
            <StepActions
              onBack={() => setStep(3)}
              loading={completing}
              label={completing ? t('auth.register.finishing') : t('auth.register.finish')}
            />
          </form>
        )}
      </AuthCard>
    </AuthLayout>
  )
}

interface StepActionsProps {
  onBack: () => void
  loading?: boolean
  label: string
}

function StepActions({ onBack, loading = false, label }: StepActionsProps) {
  const { t } = useTranslation()
  // Back sits inline with the primary action so the wizard footer keeps a
  // single row of height instead of stacking two full-width blocks.
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        className="btn btn-secondary shrink-0"
        onClick={onBack}
        disabled={loading}
      >
        {t('auth.common.back')}
      </button>
      <AuthButton className="flex-1" loading={loading}>
        {label}
      </AuthButton>
    </div>
  )
}

interface ConsentCheckboxProps {
  checked: boolean
  onChange: (checked: boolean) => void
  label: string
}

function ConsentCheckbox({ checked, onChange, label }: ConsentCheckboxProps) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input
        type="checkbox"
        className="mt-0.5 h-4 w-4 accent-primary"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="text-sm text-foreground">{label}</span>
    </label>
  )
}

interface ReviewSummaryProps {
  email: string
  profile: ProfileFormValues
  cloud: CloudPreferences
}

function ReviewSummary({ email, profile, cloud }: ReviewSummaryProps) {
  const { t, i18n } = useTranslation()
  const name = `${profile.firstName} ${profile.lastName}`.trim()
  const rows: ReadonlyArray<{ label: string; value: string }> = [
    { label: t('auth.register.review.rowEmail'), value: email },
    { label: t('auth.register.review.rowName'), value: name.length > 0 ? name : '—' },
    { label: t('auth.register.review.rowDisplayName'), value: profile.displayName.trim() || '—' },
    {
      label: t('auth.register.review.rowCountry'),
      value: countryName(profile.country || null, i18n.language) ?? '—',
    },
    { label: t('auth.register.review.rowCurrency'), value: profile.currency || '—' },
    { label: t('auth.register.review.rowLanguage'), value: profile.locale || '—' },
    { label: t('auth.register.review.rowTimezone'), value: profile.timezone || '—' },
    {
      label: t('auth.register.review.rowCloudSync'),
      value: cloud.syncOptIn
        ? t('auth.register.review.cloudInterested')
        : t('auth.register.review.cloudOff'),
    },
  ]

  return (
    <div className="space-y-2">
      {/* Two columns keep the review compact on desktop while the single
          column stays readable on phones. */}
      <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-border bg-border sm:grid-cols-2">
        {rows.map((row) => (
          <div key={row.label} className="min-w-0 bg-surface px-3 py-1">
            <dt className="text-xs text-muted">{row.label}</dt>
            <dd className="truncate text-sm font-medium text-foreground" title={row.value}>
              {row.value}
            </dd>
          </div>
        ))}
      </dl>
      <p className="text-xs text-muted">{t('auth.register.review.note')}</p>
    </div>
  )
}
