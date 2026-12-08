// Visual strength meter for a new password.
//
// It only reports a status level; the real enforcement stays on the backend.
interface PasswordStrengthProps {
  password: string
}

const LEVELS = [
  { label: 'Weak', barClass: 'bg-danger', textClass: 'text-danger' },
  { label: 'Fair', barClass: 'bg-warning', textClass: 'text-warning' },
  { label: 'Strong', barClass: 'bg-success', textClass: 'text-success' },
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
  if (password.length === 0) {
    return null
  }

  const index = levelIndex(password)
  const level = LEVELS[index]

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
        Password strength: {level.label}
      </p>
    </div>
  )
}
