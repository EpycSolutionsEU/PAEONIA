// Controlled profile fields shared by the registration profile step and the
// account settings page. The parent owns the values so switching steps or saving
// never loses what the user typed.
import { useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { AuthInput } from '../auth/AuthInput'
import { Select } from '../ui/Select'
import {
  LOCALES,
  TIMEZONES,
  countryOptions,
  currencyForCountry,
  currencyOptions,
} from '../../lib/region'

export interface ProfileFormValues {
  displayName: string
  firstName: string
  lastName: string
  country: string
  currency: string
  locale: string
  timezone: string
}

export interface ProfileFormErrors {
  firstName?: string
  lastName?: string
  displayName?: string
}

interface ProfileFieldsProps {
  values: ProfileFormValues
  onChange: (patch: Partial<ProfileFormValues>) => void
  errors?: ProfileFormErrors
  // The guided registration asks for the name in its first step, so it hides the
  // name inputs here instead of asking for them twice.
  showName?: boolean
}

const LOCALE_OPTIONS = LOCALES.map((locale) => ({ value: locale.code, label: locale.label }))
const TIMEZONE_OPTIONS = TIMEZONES.map((zone) => ({ value: zone, label: zone }))

export function ProfileFields({ values, onChange, errors = {}, showName = true }: ProfileFieldsProps) {
  const { t, i18n } = useTranslation()
  const fieldId = useId()

  // Country and currency names follow the active language, so they are rebuilt
  // whenever it changes.
  const language = i18n.language
  const countryChoices = useMemo(
    () => countryOptions(language).map((option) => ({ value: option.code, label: option.label })),
    [language],
  )
  const currencyChoices = useMemo(
    () => currencyOptions(language).map((option) => ({ value: option.code, label: option.label })),
    [language],
  )

  function handleCountry(code: string): void {
    // Pre-fill the currency with the country's default so most users never
    // have to touch the field.
    const currency = currencyForCountry(code)
    onChange({ country: code, ...(currency !== null ? { currency } : {}) })
  }

  // Picking a language is applied immediately — no save-and-reload needed.
  function handleLocale(code: string): void {
    onChange({ locale: code })
    void i18n.changeLanguage(code)
  }

  return (
    <div className="space-y-3">
      <AuthInput
        label={t('profile.fields.displayName')}
        name="displayName"
        autoComplete="nickname"
        maxLength={120}
        value={values.displayName}
        onChange={(event) => onChange({ displayName: event.target.value })}
        hint={t('profile.fields.displayNameHint')}
        error={errors.displayName}
      />

      {showName && (
        <div className="grid gap-4 sm:grid-cols-2">
          <AuthInput
            label={t('profile.fields.firstName')}
            name="firstName"
            autoComplete="given-name"
            maxLength={120}
            value={values.firstName}
            onChange={(event) => onChange({ firstName: event.target.value })}
            error={errors.firstName}
          />
          <AuthInput
            label={t('profile.fields.lastName')}
            name="lastName"
            autoComplete="family-name"
            maxLength={120}
            value={values.lastName}
            onChange={(event) => onChange({ lastName: event.target.value })}
            hint={t('common.optional')}
            error={errors.lastName}
          />
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`${fieldId}-country`}>
            {t('profile.fields.country')}
          </label>
          <Select
            id={`${fieldId}-country`}
            value={values.country}
            onChange={handleCountry}
            placeholder={t('profile.fields.notSet')}
            options={countryChoices}
          />
        </div>
        <div>
          <label className="label" htmlFor={`${fieldId}-currency`}>
            {t('profile.fields.currency')}
          </label>
          <Select
            id={`${fieldId}-currency`}
            value={values.currency}
            onChange={(currency) => onChange({ currency })}
            placeholder={t('profile.fields.notSet')}
            options={currencyChoices}
          />
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="label" htmlFor={`${fieldId}-locale`}>
            {t('profile.fields.language')}
          </label>
          <Select
            id={`${fieldId}-locale`}
            value={values.locale}
            onChange={handleLocale}
            placeholder={t('profile.fields.notSet')}
            options={LOCALE_OPTIONS}
          />
        </div>
        <div>
          <label className="label" htmlFor={`${fieldId}-timezone`}>
            {t('profile.fields.timezone')}
          </label>
          <Select
            id={`${fieldId}-timezone`}
            value={values.timezone}
            onChange={(timezone) => onChange({ timezone })}
            placeholder={t('profile.fields.notSet')}
            options={TIMEZONE_OPTIONS}
          />
          <p className="field-hint">{t('profile.fields.timezoneHint')}</p>
        </div>
      </div>
    </div>
  )
}
