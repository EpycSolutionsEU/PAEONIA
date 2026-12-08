// Application shell.
//
// A slim header holds the brand, the theme switch and the account menu; the
// routed content follows in a centred column and the floating dock provides the
// primary navigation at the bottom. The content keeps enough bottom padding so
// the dock never covers it, on any screen size.
import { Outlet } from 'react-router-dom'
import { AppHeader } from './AppHeader'
import { FloatingDock } from './navigation/FloatingDock'

export function AppLayout() {
  return (
    <div className="flex min-h-dvh flex-col bg-background text-foreground">
      <AppHeader />
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-[calc(env(safe-area-inset-bottom)+7rem)] pt-6 sm:px-6 lg:pt-10">
        <Outlet />
      </main>
      <FloatingDock />
    </div>
  )
}
