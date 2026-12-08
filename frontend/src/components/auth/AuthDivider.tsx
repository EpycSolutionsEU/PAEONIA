// Labelled rule that separates two groups of authentication methods.
//
// Centralising it keeps the "or" separator identical everywhere it is used
// (social sign-in, passkeys, additional factors).
import { useTranslation } from 'react-i18next'

interface AuthDividerProps {
  label?: string
}

export function AuthDivider({ label }: AuthDividerProps) {
  const { t } = useTranslation()
  const text = label ?? t('auth.divider.or')

  return (
    <div className="flex items-center gap-3 text-xs font-medium uppercase tracking-wide text-subtle">
      <span className="h-px flex-1 bg-border" aria-hidden="true" />
      <span>{text}</span>
      <span className="h-px flex-1 bg-border" aria-hidden="true" />
    </div>
  )
}
