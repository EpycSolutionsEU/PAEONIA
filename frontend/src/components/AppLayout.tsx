// Application shell with the main navigation and the routed content area.
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useSession } from '../session/SessionContext'
import { BrandMark } from './BrandMark'
import { ThemeToggle } from './ThemeToggle'

interface NavItem {
  to: string
  label: string
  end?: boolean
}

export function AppLayout() {
  const { t } = useTranslation()
  const { user, logout, can } = useSession()
  const navigate = useNavigate()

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

  async function handleLogout(): Promise<void> {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-4 px-6 py-3">
          <div className="flex items-center gap-8">
            <BrandMark />
            <nav className="flex items-center gap-2">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `nav-link${isActive ? ' nav-link-active' : ''}`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-3">
            {user !== null && (
              <span className="text-sm text-muted">{user.displayName ?? user.email}</span>
            )}
            <ThemeToggle />
            <button type="button" onClick={handleLogout} className="btn btn-secondary btn-sm">
              {t('app.logout')}
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
        <Outlet />
      </main>
    </div>
  )
}
