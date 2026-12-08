// Full-viewport loading indicator, used while the session is being resolved.
import { Spinner } from './Spinner'

interface LoadingStateProps {
  label?: string
}

export function LoadingState({ label = 'Loading…' }: LoadingStateProps) {
  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background text-muted"
      role="status"
      aria-live="polite"
    >
      <Spinner className="h-6 w-6 text-primary" />
      <span className="text-sm">{label}</span>
    </div>
  )
}
