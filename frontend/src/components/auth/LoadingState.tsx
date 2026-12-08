// Full-viewport loading indicator, used while the session is being resolved.
import { useTranslation } from 'react-i18next'
import { Spinner } from './Spinner'

interface LoadingStateProps {
  label?: string
}

export function LoadingState({ label }: LoadingStateProps) {
  const { t } = useTranslation()
  const text = label ?? t('auth.loading.label')

  return (
    <div
      className="flex min-h-dvh flex-col items-center justify-center gap-3 bg-background text-muted"
      role="status"
      aria-live="polite"
    >
      <Spinner className="h-6 w-6 text-primary" />
      <span className="text-sm">{text}</span>
    </div>
  )
}
