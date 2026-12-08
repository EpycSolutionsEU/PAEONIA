// Application shell with the main navigation and the routed content area.
//
// The header stays in one row from the large breakpoint upwards and folds into
// a scrollable navigation row on smaller screens, so every area stays reachable
// without a hidden menu.
import { NavLink, Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useSession } from '../session/SessionContext'
import { BrandMark } from './BrandMark'
import { ThemeToggle } from './ThemeToggle'
import { UserMenu } from './UserMenu'

interface NavItem {
  to: string
  label: string
  end?: boolean
}

export function AppLayout() {
  const { t } = useTranslation()
  const { can } = useSession()

  const navItems: NavItem[] = [
    { to: '/', label: t('app.nav.dashboard'), end: true },
    { to: '/accounts', label: t('app.nav.accounts') },
    { to: '/transactions', label: t('app.nav.transactions') },
    { to: '/import', label: t('app.nav.import') },
    { to: '/account', label: t('app.nav.settings') },
    { to: '/security', label: t('app.nav.security') },
  ]

  // The admin entry is shown only to users holding the administration permission.
  if (can('admin.access')) {
    navItems.push({ to: '/admin', label: t('app.nav.admin') })
  }

  const renderNav = (className: string) => (
    <nav className={className} aria-label={t('app.nav.ariaLabel')}>
      {navItems.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) => `nav-link${isActive ? ' nav-link-active' : ''}`}
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  )

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-40 border-b border-border bg-surface">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-6">
            <BrandMark />
            {renderNav('hidden items-center gap-1 lg:flex')}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <ThemeToggle />
            <UserMenu />
          </div>
        </div>
        {renderNav('flex items-center gap-1 overflow-x-auto px-4 pb-3 sm:px-6 lg:hidden')}
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:py-10">
        <Outlet />
      </main>
    </div>
  )
}
