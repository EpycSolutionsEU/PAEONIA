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
      className="rounded-md border border-border px-2.5 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-surface-muted"
    >
      {isDark ? 'Light' : 'Dark'}
    </button>
  )
}
