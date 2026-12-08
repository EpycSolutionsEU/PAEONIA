// Shared frame for the dashboard panels.
//
// Every dashboard panel uses the same chrome: a compact header row with a title,
// an optional description and an optional action, above a padded body. Keeping
// it in one place stops the panels from drifting apart visually and gives the
// loading, error and empty states a consistent look.
import type { ReactNode } from 'react'

interface PanelProps {
  title: string
  description?: string
  action?: ReactNode
  className?: string
  children: ReactNode
}

export function Panel({ title, description, action, className, children }: PanelProps) {
  return (
    <section className={className === undefined ? 'card' : `card ${className}`}>
      <div className="panel-head">
        <div className="min-w-0">
          <h2 className="panel-title">{title}</h2>
          {description !== undefined && <p className="panel-description">{description}</p>}
        </div>
        {action !== undefined && <div className="flex shrink-0 items-center gap-2">{action}</div>}
      </div>
      <div className="panel-body">{children}</div>
    </section>
  )
}

// A neutral message used where a panel has nothing to show yet.
export function PanelMessage({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="py-8 text-center">
      <p className="text-sm font-medium text-muted">{title}</p>
      {hint !== undefined && <p className="mt-1 text-xs text-subtle">{hint}</p>}
    </div>
  )
}

// A failed panel keeps the rest of the dashboard usable and offers a retry.
export function PanelError({
  message,
  retryLabel,
  onRetry,
}: {
  message: string
  retryLabel: string
  onRetry: () => void
}) {
  return (
    <div className="py-6 text-center">
      <p className="text-sm text-danger" role="alert">
        {message}
      </p>
      <button type="button" className="btn btn-secondary btn-sm mt-3" onClick={onRetry}>
        {retryLabel}
      </button>
    </div>
  )
}

// Placeholder rows shown while a panel loads.
export function PanelSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: rows }, (_value, index) => (
        <div key={index} className="h-9 animate-pulse rounded-lg bg-surface-elevated" />
      ))}
    </div>
  )
}
