// Application shell.
//
// The shell is a classic two-column layout: a permanent, collapsible sidebar
// carries the whole navigation, a slim sticky topbar carries the page context
// and the global actions, and the routed page fills the remaining space. On
// small screens the sidebar becomes a drawer (see NavDrawer) and the topbar
// gains the trigger for it.
import { useCallback, useState } from 'react'
import { Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AppSidebar } from './shell/AppSidebar'
import { AppTopbar } from './shell/AppTopbar'
import { NavDrawer } from './shell/NavDrawer'

const SIDEBAR_KEY = 'paeonia-sidebar'

// Remembers whether the sidebar was collapsed to the icon rail.
function readSidebarCollapsed(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_KEY) === 'collapsed'
  } catch {
    return false
  }
}

export function AppLayout() {
  const { t } = useTranslation()
  const [collapsed, setCollapsed] = useState(readSidebarCollapsed)
  const [drawerOpen, setDrawerOpen] = useState(false)

  const toggleCollapsed = useCallback((): void => {
    setCollapsed((value) => {
      const next = !value
      try {
        window.localStorage.setItem(SIDEBAR_KEY, next ? 'collapsed' : 'expanded')
      } catch {
        // Persisting the preference is best-effort; the state still applies.
      }
      return next
    })
  }, [])

  const openDrawer = useCallback((): void => setDrawerOpen(true), [])
  const closeDrawer = useCallback((): void => setDrawerOpen(false), [])

  return (
    <div className="flex min-h-dvh bg-background text-foreground">
      {/* Keyboard users can jump straight past the navigation to the content. */}
      <a href="#main-content" className="skip-link">
        {t('app.skipToContent')}
      </a>

      <AppSidebar collapsed={collapsed} onToggleCollapsed={toggleCollapsed} />
      <NavDrawer open={drawerOpen} onClose={closeDrawer} />

      <div className="flex min-w-0 flex-1 flex-col">
        <AppTopbar onOpenNavigation={openDrawer} />
        <main
          id="main-content"
          tabIndex={-1}
          className="mx-auto w-full max-w-[88rem] flex-1 px-4 py-6 outline-none sm:px-6 lg:px-8 lg:py-8"
        >
          <Outlet />
        </main>
      </div>
    </div>
  )
}
