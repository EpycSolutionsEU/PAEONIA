// Button that switches between the light and dark theme.
//
// The icon reflects the theme that will be applied when it is pressed.
import { useTranslation } from 'react-i18next'
import { toggleTheme, useTheme } from '../lib/theme'

export function ThemeToggle() {
  const { t } = useTranslation()
  const theme = useTheme()
  const isDark = theme === 'dark'
  const label = isDark ? t('app.theme.switchToLight') : t('app.theme.switchToDark')

  return (
    <button type="button" onClick={toggleTheme} aria-label={label} title={label} className="icon-button">
      {isDark ? <SunGlyph /> : <MoonGlyph />}
    </button>
  )
}

function SunGlyph() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" aria-hidden="true">
      <circle cx="10" cy="10" r="3.5" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </svg>
  )
}

function MoonGlyph() {
  return (
    <svg viewBox="0 0 20 20" className="h-4 w-4" fill="none" aria-hidden="true">
      <path
        d="M16 11.6A6.5 6.5 0 0 1 8.4 4a6.5 6.5 0 1 0 7.6 7.6Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
