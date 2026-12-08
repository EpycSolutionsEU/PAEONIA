// The framed surface that holds an authentication form.
//
// The header is left aligned and the content keeps a comfortable rhythm so
// every step of the authentication journey shares the same frame.
import type { ReactNode } from 'react'

interface AuthCardProps {
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
}

export function AuthCard({ title, description, children, footer }: AuthCardProps) {
  return (
    <section className="auth-card">
      <header className="mb-3 space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
        {description !== undefined && (
          <p className="text-sm leading-relaxed text-muted">{description}</p>
        )}
      </header>
      {children}
      {footer !== undefined && (
        <div className="mt-5 border-t border-border pt-4 text-sm text-muted">{footer}</div>
      )}
    </section>
  )
}
