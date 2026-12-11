// Shared frame for the settings area.
//
// The sidebar carries a single settings entry; the settings themselves are
// sorted into tabs here, on the page. The tab links stay mounted inside the
// guarded route so every tab is only rendered once the user is signed in.
import { NavLink, Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

interface SettingsTab {
  to: string
  labelKey: string
  end?: boolean
}

export function SettingsLayout() {
  const { t } = useTranslation()
  const tabs: readonly SettingsTab[] = [
    { to: '/settings', labelKey: 'app.settings.tabs.appearance', end: true },
    { to: '/settings/profile', labelKey: 'app.settings.tabs.profile' },
    { to: '/settings/security', labelKey: 'app.settings.tabs.security' },
    { to: '/settings/notifications', labelKey: 'app.settings.tabs.notifications' },
  ]

  return (
    <div>
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {t('app.settings.title')}
        </h1>
        <p className="mt-1.5 text-sm text-muted">{t('app.settings.subtitle')}</p>
      </header>
      <nav
        className="mb-6 flex flex-wrap gap-2 border-b border-border"
        aria-label={t('app.settings.navAriaLabel')}
      >
        {tabs.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            className={({ isActive }) => `nav-link${isActive ? ' nav-link-active' : ''}`}
          >
            {t(tab.labelKey)}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </div>
  )
}
