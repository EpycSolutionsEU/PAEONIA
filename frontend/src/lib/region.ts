// Region, locale, currency and time-zone data for the personal profile step.
//
// The lists are suggestions: every value stays editable in the account
// settings. Detection only pre-fills a sensible default and never blocks the
// user, and the backend remains the authoritative validator.
//
// The language list is not defined here. It comes from the i18n module so the
// picker can only ever offer a language the interface is actually translated
// into.
import { FALLBACK_LANGUAGE, SUPPORTED_LANGUAGES, resolveLanguage } from '../i18n/languages'

export interface Country {
  code: string
  name: string
  // The currency normally used in that country, used to pre-fill the field.
  currency: string
}

// A practical selection of countries with their default currency. The two
// letter codes follow ISO 3166-1 alpha-2. The `name` is the English fallback
// used when the runtime cannot localise a country code.
export const COUNTRIES: readonly Country[] = [
  { code: 'AR', name: 'Argentina', currency: 'ARS' },
  { code: 'AU', name: 'Australia', currency: 'AUD' },
  { code: 'AT', name: 'Austria', currency: 'EUR' },
  { code: 'BE', name: 'Belgium', currency: 'EUR' },
  { code: 'BR', name: 'Brazil', currency: 'BRL' },
  { code: 'BG', name: 'Bulgaria', currency: 'BGN' },
  { code: 'CA', name: 'Canada', currency: 'CAD' },
  { code: 'CL', name: 'Chile', currency: 'CLP' },
  { code: 'CN', name: 'China', currency: 'CNY' },
  { code: 'CO', name: 'Colombia', currency: 'COP' },
  { code: 'HR', name: 'Croatia', currency: 'EUR' },
  { code: 'CZ', name: 'Czechia', currency: 'CZK' },
  { code: 'DK', name: 'Denmark', currency: 'DKK' },
  { code: 'EG', name: 'Egypt', currency: 'EGP' },
  { code: 'EE', name: 'Estonia', currency: 'EUR' },
  { code: 'FI', name: 'Finland', currency: 'EUR' },
  { code: 'FR', name: 'France', currency: 'EUR' },
  { code: 'DE', name: 'Germany', currency: 'EUR' },
  { code: 'GR', name: 'Greece', currency: 'EUR' },
  { code: 'HK', name: 'Hong Kong', currency: 'HKD' },
  { code: 'HU', name: 'Hungary', currency: 'HUF' },
  { code: 'IS', name: 'Iceland', currency: 'ISK' },
  { code: 'IN', name: 'India', currency: 'INR' },
  { code: 'ID', name: 'Indonesia', currency: 'IDR' },
  { code: 'IE', name: 'Ireland', currency: 'EUR' },
  { code: 'IL', name: 'Israel', currency: 'ILS' },
  { code: 'IT', name: 'Italy', currency: 'EUR' },
  { code: 'JP', name: 'Japan', currency: 'JPY' },
  { code: 'KE', name: 'Kenya', currency: 'KES' },
  { code: 'LV', name: 'Latvia', currency: 'EUR' },
  { code: 'LT', name: 'Lithuania', currency: 'EUR' },
  { code: 'LU', name: 'Luxembourg', currency: 'EUR' },
  { code: 'MY', name: 'Malaysia', currency: 'MYR' },
  { code: 'MX', name: 'Mexico', currency: 'MXN' },
  { code: 'MA', name: 'Morocco', currency: 'MAD' },
  { code: 'NL', name: 'Netherlands', currency: 'EUR' },
  { code: 'NZ', name: 'New Zealand', currency: 'NZD' },
  { code: 'NG', name: 'Nigeria', currency: 'NGN' },
  { code: 'NO', name: 'Norway', currency: 'NOK' },
  { code: 'PH', name: 'Philippines', currency: 'PHP' },
  { code: 'PL', name: 'Poland', currency: 'PLN' },
  { code: 'PT', name: 'Portugal', currency: 'EUR' },
  { code: 'RO', name: 'Romania', currency: 'RON' },
  { code: 'SA', name: 'Saudi Arabia', currency: 'SAR' },
  { code: 'SG', name: 'Singapore', currency: 'SGD' },
  { code: 'SK', name: 'Slovakia', currency: 'EUR' },
  { code: 'SI', name: 'Slovenia', currency: 'EUR' },
  { code: 'ZA', name: 'South Africa', currency: 'ZAR' },
  { code: 'KR', name: 'South Korea', currency: 'KRW' },
  { code: 'ES', name: 'Spain', currency: 'EUR' },
  { code: 'SE', name: 'Sweden', currency: 'SEK' },
  { code: 'CH', name: 'Switzerland', currency: 'CHF' },
  { code: 'TW', name: 'Taiwan', currency: 'TWD' },
  { code: 'TH', name: 'Thailand', currency: 'THB' },
  { code: 'TR', name: 'Türkiye', currency: 'TRY' },
  { code: 'UA', name: 'Ukraine', currency: 'UAH' },
  { code: 'AE', name: 'United Arab Emirates', currency: 'AED' },
  { code: 'GB', name: 'United Kingdom', currency: 'GBP' },
  { code: 'US', name: 'United States', currency: 'USD' },
  { code: 'VN', name: 'Vietnam', currency: 'VND' },
].sort((a, b) => a.name.localeCompare(b.name))

const COUNTRY_BY_CODE = new Map(COUNTRIES.map((country) => [country.code, country]))

// Currencies offered in the profile, including a few common ones that are not
// the default of any listed country (they can still be selected).
const EXTRA_CURRENCIES = ['EUR', 'USD', 'GBP', 'CHF', 'JPY', 'CNY']

export interface CurrencyOption {
  code: string
  label: string
}

export interface LocaleOption {
  code: string
  label: string
}

// Only the languages the interface is translated into, labelled with their own
// name so the option reads the same in every language.
export const LOCALES: readonly LocaleOption[] = SUPPORTED_LANGUAGES.map((language) => ({
  code: language.code,
  label: language.label,
}))

// Time zones for the profile. Falls back to a short list when the runtime does
// not expose the full set.
export const TIMEZONES: readonly string[] = listTimezones()

// Localises a country code for display ("DE" -> "Germany" / "Deutschland").
export function countryName(code: string | null, locale: string = FALLBACK_LANGUAGE): string | null {
  if (code === null) return null
  const localised = displayName('region', locale)?.(code)
  return localised ?? COUNTRY_BY_CODE.get(code)?.name ?? code
}

// Returns the currency normally used in the given country, if known.
export function currencyForCountry(code: string | null): string | null {
  if (code === null) return null
  return COUNTRY_BY_CODE.get(code)?.currency ?? null
}

// Country options with localised names, sorted for the active language.
export function countryOptions(locale: string = FALLBACK_LANGUAGE): CurrencyOption[] {
  return COUNTRIES.map((country) => ({
    code: country.code,
    label: countryName(country.code, locale) ?? country.name,
  })).sort((a, b) => a.label.localeCompare(b.label, locale))
}

// Currency options with localised names, sorted for the active language.
export function currencyOptions(locale: string = FALLBACK_LANGUAGE): CurrencyOption[] {
  const codes = new Set<string>(EXTRA_CURRENCIES)
  for (const country of COUNTRIES) {
    codes.add(country.currency)
  }
  const name = displayName('currency', locale)
  return [...codes]
    .map((code) => ({ code, label: name === null ? code : `${code} — ${name(code) ?? code}` }))
    .sort((a, b) => a.code.localeCompare(b.code))
}

// Detects the browser's preferred language (e.g. "de-DE" -> "de").
export function detectLocale(): string {
  const languages = typeof navigator === 'undefined' ? [] : navigator.languages
  const candidate = languages.length > 0 ? languages[0] : undefined
  return resolveLanguage(candidate)
}

// Reduces a BCP 47 tag to its language subtag, keeping only a supported
// interface language and falling back to English.
export function normaliseLocale(value: string | null | undefined): string {
  return resolveLanguage(value)
}

// Detects the region from the preferred language (e.g. "de-AT" -> "AT").
export function detectCountry(): string | null {
  if (typeof navigator === 'undefined') return null
  for (const tag of navigator.languages) {
    const region = regionFromTag(tag)
    if (region !== null && COUNTRY_BY_CODE.has(region)) {
      return region
    }
  }
  return null
}

// Detects the current IANA time zone of the browser.
export function detectTimezone(): string {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone
    return zone.length > 0 ? zone : 'UTC'
  } catch {
    return 'UTC'
  }
}

function regionFromTag(tag: string): string | null {
  const parts = tag.split('-')
  for (const part of parts.slice(1)) {
    if (/^[A-Za-z]{2}$/.test(part)) {
      return part.toUpperCase()
    }
  }
  // A bare language tag maps to its most common region.
  const base = parts[0]?.toLowerCase()
  const common: Record<string, string> = {
    de: 'DE',
    en: 'US',
  }
  if (base === undefined) {
    return null
  }
  return common[base] ?? null
}

type DisplayNamesCtor = new (
  locales: string[],
  options: { type: string },
) => { of: (code: string) => string | undefined }

type DisplayNamesFn = (code: string) => string | null

// Wraps `Intl.DisplayNames` so a missing or unsupported runtime degrades to no
// localisation instead of throwing.
function displayName(type: string, locale: string): DisplayNamesFn | null {
  const ctor = (Intl as unknown as { DisplayNames?: DisplayNamesCtor }).DisplayNames
  if (ctor === undefined) return null
  try {
    const names = new ctor([locale], { type })
    return (code) => names.of(code) ?? null
  } catch {
    return null
  }
}

function listTimezones(): string[] {
  const supported = (
    Intl as unknown as { supportedValuesOf?: (key: string) => string[] }
  ).supportedValuesOf
  if (typeof supported === 'function') {
    try {
      const zones = supported('timeZone')
      if (Array.isArray(zones) && zones.length > 0) {
        return zones
      }
    } catch {
      // Fall through to the static list.
    }
  }
  return [
    'UTC',
    'Europe/London',
    'Europe/Berlin',
    'Europe/Paris',
    'Europe/Madrid',
    'Europe/Rome',
    'Europe/Amsterdam',
    'Europe/Warsaw',
    'Europe/Zurich',
    'Europe/Stockholm',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'America/Sao_Paulo',
    'Asia/Tokyo',
    'Asia/Shanghai',
    'Asia/Singapore',
    'Asia/Kolkata',
    'Asia/Dubai',
    'Australia/Sydney',
  ]
}
