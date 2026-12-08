// The single card that frames an authentication form.
import type { ReactNode } from 'react'

interface AuthCardProps {
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
}

export function AuthCard({ title, description, children, footer }: AuthCardProps) {
  return (
    <section className="card p-6 sm:p-8">
      <header className="mb-6 space-y-1.5 text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">{title}</h1>
        {description !== undefined && <p className="text-sm text-muted">{description}</p>}
      </header>
      {children}
      {footer !== undefined && (
        <div className="mt-6 border-t border-border pt-4 text-center text-sm text-muted">
          {footer}
        </div>
      )}
    </section>
  )
}
