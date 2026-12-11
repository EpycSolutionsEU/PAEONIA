// Shared shell for the administration pages.
//
// It renders the section heading and a tab navigation between the provider,
// role and user views. The tab links stay mounted inside the guarded admin
// route so permissions have already been checked by the time they render.
import { NavLink, Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

interface AdminTab {
  to: string
  label: string
  end?: boolean
}

export function AdminLayout() {
  const { t } = useTranslation()
  const tabs: readonly AdminTab[] = [
    { to: '/admin', label: t('admin.layout.tabs.providers'), end: true },
    { to: '/admin/roles', label: t('admin.layout.tabs.roles') },
    { to: '/admin/users', label: t('admin.layout.tabs.users') },
  ]

  return (
    <div>
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {t('admin.layout.title')}
        </h1>
        <p className="mt-1.5 text-sm text-muted">{t('admin.layout.subtitle')}</p>
      </header>
      <nav
        className="mb-6 flex flex-wrap gap-2 border-b border-border"
        aria-label={t('admin.layout.navAriaLabel')}
      >
        {tabs.map((tab) => (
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
