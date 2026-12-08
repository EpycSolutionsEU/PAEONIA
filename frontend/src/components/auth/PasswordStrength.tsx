// Visual strength meter for a new password.
//
// It only reports a status level; the real enforcement stays on the backend.
import { useTranslation } from 'react-i18next'

interface PasswordStrengthProps {
  password: string
}

const LEVEL_STYLES = [
  { barClass: 'bg-danger', textClass: 'text-danger' },
  { barClass: 'bg-warning', textClass: 'text-warning' },
  { barClass: 'bg-success', textClass: 'text-success' },
] as const

function levelIndex(password: string): 0 | 1 | 2 {
  let score = 0
  if (password.length >= 8) score += 1
  if (password.length >= 12) score += 1
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1
  if (/\d/.test(password)) score += 1
  if (/[^A-Za-z0-9]/.test(password)) score += 1
  if (score >= 4) return 2
  if (score >= 2) return 1
  return 0
}

export function PasswordStrength({ password }: PasswordStrengthProps) {
  const { t } = useTranslation()

  if (password.length === 0) {
    return null
  }

  const index = levelIndex(password)
  const level = LEVEL_STYLES[index]
  const labels = [
    t('auth.passwordStrength.weak'),
    t('auth.passwordStrength.fair'),
    t('auth.passwordStrength.strong'),
  ] as const

  return (
    <div className="mt-2" aria-live="polite">
      <div className="flex gap-1" aria-hidden="true">
        {[0, 1, 2].map((step) => (
          <span
            key={step}
            className={`h-1 flex-1 rounded-full ${step <= index ? level.barClass : 'bg-border'}`}
          />
        ))}
      </div>
      <p className={`mt-1 text-xs font-medium ${level.textClass}`}>
        {t('auth.passwordStrength.label', { level: labels[index] })}
      </p>
    </div>
  )
}
