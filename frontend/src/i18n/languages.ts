// The languages the interface is actually translated into.
//
// This list is the single source of truth for the language picker: only these
// codes are offered, and English is the fallback for every missing key.
export interface SupportedLanguage {
  code: string
  // The language's own name (endonym), so the option reads the same in every
  // interface language — "Deutsch" rather than "German".
  label: string
}

export const SUPPORTED_LANGUAGES: readonly SupportedLanguage[] = [
  { code: 'en', label: 'English' },
  { code: 'de', label: 'Deutsch' },
]

export const FALLBACK_LANGUAGE = 'en'

export const LANGUAGE_CODES: readonly string[] = SUPPORTED_LANGUAGES.map((entry) => entry.code)

// Accepts a full BCP 47 tag or a bare language code and reports whether the
// interface can be shown in that language.
export function isSupportedLanguage(value: string): boolean {
  const base = value.toLowerCase().split('-')[0] ?? ''
  return LANGUAGE_CODES.includes(base)
}

// Reduces any tag to a supported interface language, falling back to English.
export function resolveLanguage(value: string | null | undefined): string {
  if (value === null || value === undefined || value.length === 0) return FALLBACK_LANGUAGE
  const base = value.toLowerCase().split('-')[0] ?? ''
  return LANGUAGE_CODES.includes(base) ? base : FALLBACK_LANGUAGE
}
