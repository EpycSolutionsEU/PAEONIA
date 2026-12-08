// Shared full-screen layout for every public authentication screen.
//
// On large screens the page is split into a brand panel and the form column so
// the available space is used deliberately and the identity is present without
// overwhelming the task. Below that breakpoint the brand panel collapses and
// the form takes the full width, keeping the composition compact on phones.
import type { ReactNode } from 'react'
import { BrandMark } from '../BrandMark'
import { ThemeToggle } from '../ThemeToggle'

interface AuthLayoutProps {
  children: ReactNode
}

const HIGHLIGHTS: readonly string[] = [
  'Bring every account into one view',
  'Follow each transaction as it happens',
  'Import your history in a few clicks',
]

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen bg-background text-foreground">
      <aside className="relative hidden w-[44%] shrink-0 flex-col justify-between border-r border-border bg-surface p-10 lg:flex xl:w-[40%] xl:p-14">
        <BrandMark size="md" />
        <div className="max-w-sm space-y-6">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight text-foreground xl:text-4xl">
            Every account. Every transaction.{' '}
            <span className="text-primary">One clear view.</span>
          </h2>
          <ul className="space-y-3">
            {HIGHLIGHTS.map((item) => (
              <li key={item} className="flex items-start gap-3 text-sm text-muted">
                <span
                  className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-primary/15 text-primary"
                  aria-hidden="true"
                >
                  <CheckGlyph />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-subtle">Private by design — your data stays yours.</p>
      </aside>

      <div className="flex flex-1 flex-col">
        <header className="flex items-center justify-between px-5 py-4 sm:px-8 lg:justify-end">
          <BrandMark className="lg:hidden" />
          <ThemeToggle />
        </header>
        <main className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
          <div className="w-full max-w-md">{children}</div>
        </main>
        <footer className="px-5 pb-6 text-center text-xs text-subtle sm:px-8">
          © {new Date().getFullYear()} PAEONIA
        </footer>
      </div>
    </div>
  )
}

function CheckGlyph() {
  return (
    <svg viewBox="0 0 12 12" className="h-3 w-3" fill="none">
      <path
        d="M2.5 6.2 5 8.7l4.5-5.4"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
