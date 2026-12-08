// Application shell with the main navigation and the routed content area.
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useSession } from '../session/SessionContext'
import { BrandMark } from './BrandMark'
import { ThemeToggle } from './ThemeToggle'

interface NavItem {
  to: string
  label: string
  end?: boolean
}

const NAV_ITEMS: readonly NavItem[] = [
  { to: '/', label: 'Dashboard', end: true },
  { to: '/accounts', label: 'Accounts' },
  { to: '/transactions', label: 'Transactions' },
  { to: '/import', label: 'Import' },
  { to: '/security', label: 'Security' },
]

// Shown only to users holding the administration permission.
const ADMIN_NAV_ITEM: NavItem = { to: '/admin', label: 'Admin' }

export function AppLayout() {
  const { user, logout, can } = useSession()
  const navigate = useNavigate()

  const navItems = can('admin.access') ? [...NAV_ITEMS, ADMIN_NAV_ITEM] : NAV_ITEMS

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
              Logout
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
