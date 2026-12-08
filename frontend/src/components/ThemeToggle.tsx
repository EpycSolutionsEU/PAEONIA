// Button that switches between the light and dark theme.
import { toggleTheme, useTheme } from '../lib/theme'

export function ThemeToggle() {
  const theme = useTheme()
  const isDark = theme === 'dark'
  const label = isDark ? 'Switch to light theme' : 'Switch to dark theme'

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      className="btn btn-secondary btn-sm"
    >
      {isDark ? 'Light' : 'Dark'}
    </button>
  )
}
