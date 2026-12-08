// Shared full-screen layout for every public authentication screen.
//
// On large screens the page is split into a brand panel and the form column so
// the available space is used deliberately and the identity is present without
// overwhelming the task. Below that breakpoint the brand panel collapses and
// the form takes the full width, keeping the composition compact on phones.
//
// Height handling: the page is always at least one dynamic viewport tall
// (`dvh`, so mobile browser chrome is accounted for). On large screens it is
// pinned to exactly one viewport and the form region becomes the only scroll
// container, so a short laptop viewport scrolls just the form instead of the
// whole page. Phones keep natural page scrolling.
import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { BrandMark } from '../BrandMark'
import { ThemeToggle } from '../ThemeToggle'

interface AuthLayoutProps {
  children: ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  const { t } = useTranslation()
  const highlights = [
    t('auth.layout.highlightAccounts'),
    t('auth.layout.highlightTransactions'),
    t('auth.layout.highlightImport'),
  ]

  return (
    <div className="flex min-h-dvh bg-background text-foreground lg:h-dvh lg:overflow-hidden">
      <aside className="relative hidden w-[44%] shrink-0 flex-col justify-between border-r border-border bg-surface p-8 lg:flex xl:w-[40%] xl:p-12">
        <BrandMark size="md" />
        <div className="max-w-sm space-y-5">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight text-foreground xl:text-4xl">
            {t('auth.layout.headline')}{' '}
            <span className="text-primary">{t('auth.layout.headlineHighlight')}</span>
          </h2>
          <ul className="space-y-2.5">
            {highlights.map((item) => (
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
        <p className="text-xs text-subtle">{t('auth.layout.privacyNote')}</p>
      </aside>

      <div className="flex min-h-0 flex-1 flex-col">
        <header className="flex items-center justify-between px-5 py-3 sm:px-8 lg:justify-end">
          <BrandMark className="lg:hidden" />
          <ThemeToggle />
        </header>
        <main className="flex min-h-0 flex-1 flex-col overflow-y-auto px-5 py-5 sm:px-8">
          {/* `m-auto` centres the card when there is room and falls back to the
              top when the content is taller than the viewport, so nothing is
              ever pushed out of reach inside the scroll region. */}
          <div className="m-auto w-full max-w-md">{children}</div>
        </main>
        <footer className="px-5 pb-4 text-center text-xs text-subtle sm:px-8">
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
