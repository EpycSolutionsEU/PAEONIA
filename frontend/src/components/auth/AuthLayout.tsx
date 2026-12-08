// Shared full-screen layout for every public authentication screen.
//
// It keeps the brand mark, the theme switch and the content column in the same
// place so login and registration look and behave identically.
import type { ReactNode } from 'react'
import { ThemeToggle } from '../ThemeToggle'

interface AuthLayoutProps {
  children: ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="flex items-center justify-between px-4 py-4 sm:px-6">
        <span className="flex items-center gap-2 text-sm font-semibold tracking-tight text-foreground">
          <span
            className="grid h-7 w-7 place-items-center rounded-lg bg-primary text-sm font-bold text-white"
            aria-hidden="true"
          >
            P
          </span>
          PAEONIA
        </span>
        <ThemeToggle />
      </header>
      <main className="flex flex-1 items-start justify-center px-4 py-8 sm:items-center sm:py-12">
        <div className="w-full max-w-md">{children}</div>
      </main>
      <footer className="px-4 py-6 text-center text-xs text-subtle sm:px-6">
        © {new Date().getFullYear()} PAEONIA
      </footer>
    </div>
  )
}
