// The application topbar: a slim, sticky bar above the content.
//
// It carries the context of the current page (breadcrumbs, which end in the
// current area's title), the mobile navigation trigger and the global actions:
// notifications, the theme switch and the account menu. It deliberately holds
// no navigation of its own — that lives entirely in the sidebar.
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Bell, Menu } from 'lucide-react'
import { ThemeToggle } from '../ThemeToggle'
import { UserMenu } from '../UserMenu'
import { Breadcrumbs } from './Breadcrumbs'

export function AppTopbar({ onOpenNavigation }: { onOpenNavigation: () => void }) {
  const { t } = useTranslation()

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-background/85 backdrop-blur-sm">
      <div className="flex items-center gap-3 px-4 py-3 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onOpenNavigation}
          aria-label={t('app.shell.openNavigation')}
          className="icon-button lg:hidden"
        >
          <Menu className="h-4 w-4" aria-hidden="true" />
        </button>

        <Breadcrumbs />

        <div className="ml-auto flex shrink-0 items-center gap-2">
          <Link
            to="/notifications"
            aria-label={t('app.shell.notifications')}
            title={t('app.shell.notifications')}
            className="icon-button"
          >
            <Bell className="h-4 w-4" aria-hidden="true" />
          </Link>
          <ThemeToggle />
          <UserMenu />
        </div>
      </div>
    </header>
  )
}
