// Application shell.
//
// A slim header holds the brand, the theme switch and the account menu; the
// routed content follows in a centred column and the floating dock provides the
// primary navigation at the bottom. The content keeps enough bottom padding so
// the dock never covers it, on any screen size.
import { Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AppHeader } from './AppHeader'
import { FloatingDock } from './navigation/FloatingDock'

export function AppLayout() {
  const { t } = useTranslation()

  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      {/* Keyboard users can jump straight past the header to the content. */}
      <a href="#main-content" className="skip-link">
        {t('app.skipToContent')}
      </a>
      <AppHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto w-full max-w-7xl flex-1 px-4 pb-[calc(env(safe-area-inset-bottom)+7rem)] pt-6 outline-none sm:px-6 lg:pt-10"
      >
        <Outlet />
      </main>
      <FloatingDock />
    </div>
  )
}
