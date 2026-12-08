// Shared shell for the administration pages.
//
// It renders the section heading and a tab navigation between the provider,
// role and user views. The tab links stay mounted inside the guarded admin
// route so permissions have already been checked by the time they render.
import { NavLink, Outlet } from 'react-router-dom'

interface AdminTab {
  to: string
  label: string
  end?: boolean
}

const TABS: readonly AdminTab[] = [
  { to: '/admin', label: 'Providers', end: true },
  { to: '/admin/roles', label: 'Roles' },
  { to: '/admin/users', label: 'Users' },
]

export function AdminLayout() {
  return (
    <div>
      <header className="mb-6">
        <h1 className="text-2xl font-semibold text-foreground">Administration</h1>
        <p className="mt-1 text-sm text-muted">
          Manage sign-in providers, roles and who may use them.
        </p>
      </header>
      <nav className="mb-6 flex flex-wrap gap-2 border-b border-border" aria-label="Admin sections">
        {TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) => `nav-link${isActive ? ' nav-link-active' : ''}`}
          >
            {tab.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  )
}
