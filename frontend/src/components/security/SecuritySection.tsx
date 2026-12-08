// Card wrapper that gives every account-security area the same structure.
import type { ReactNode } from 'react'

interface SecuritySectionProps {
  title: string
  description?: string
  action?: ReactNode
  children: ReactNode
}

export function SecuritySection({ title, description, action, children }: SecuritySectionProps) {
  return (
    <section className="card p-6">
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          {description !== undefined && <p className="text-sm text-muted">{description}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}
