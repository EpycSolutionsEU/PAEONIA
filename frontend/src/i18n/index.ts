// i18next setup for the interface language.
//
// Every area keeps its own resource module, and they are merged into a single
// namespace so components can simply call `t('auth.login.title')`. English is
// the fallback for any key that a translation is missing.
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { FALLBACK_LANGUAGE, LANGUAGE_CODES, resolveLanguage } from './languages'
import en from './locales/en'
import de from './locales/de'

const STORAGE_KEY = 'paeonia.language'

// The stored choice wins, then the browser preference, then the fallback.
// Only a language that is actually translated is ever accepted.
function initialLanguage(): string {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored !== null) return resolveLanguage(stored)
  } catch {
    // Storage can be unavailable (private mode); fall through to detection.
  }
  const detected = typeof navigator === 'undefined' ? undefined : navigator.languages[0]
  return resolveLanguage(detected)
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: en },
    de: { translation: de },
  },
  lng: initialLanguage(),
  fallbackLng: FALLBACK_LANGUAGE,
  supportedLngs: [...LANGUAGE_CODES],
  interpolation: { escapeValue: false },
})

// Persist the choice so it survives a reload, and keep the document language in
// sync for assistive technology and spell checking.
function applyDocumentLanguage(language: string): void {
  document.documentElement.lang = resolveLanguage(language)
}

i18n.on('languageChanged', (language) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, language)
  } catch {
    // Persisting is best-effort; the in-memory language still works.
  }
  applyDocumentLanguage(language)
})

applyDocumentLanguage(i18n.language)

export { SUPPORTED_LANGUAGES } from './languages'
export default i18n
