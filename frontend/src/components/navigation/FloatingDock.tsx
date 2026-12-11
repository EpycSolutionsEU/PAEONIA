// The primary navigation of the application: a floating dock that sits
// horizontally centred above the bottom edge of the viewport.
//
// It carries only the main areas. Everything deeper (import, security,
// settings, account administration) is reached from inside its area, so the
// dock never turns into a list of every possible page. Because the dock is
// rendered by the application shell it appears identically on every main area.
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import type { LucideIcon } from 'lucide-react'
import {
  ArrowLeftRight,
  ChartPie,
  Cloud,
  LayoutDashboard,
  Sparkles,
  UserRound,
  Wallet,
} from 'lucide-react'

interface DockItem {
  // Route the item leads to.
  to: string
  // Key under `app.dock` that holds the visible label.
  labelKey: 'home' | 'accounts' | 'activity' | 'insights' | 'agent' | 'cloud' | 'profile'
  icon: LucideIcon
  // Extra routes that belong to this area, so a sub-page still highlights the
  // area it was opened from (for example the import page belongs to accounts).
  matches?: readonly string[]
}

const ITEMS: readonly DockItem[] = [
  { to: '/', labelKey: 'home', icon: LayoutDashboard },
  { to: '/accounts', labelKey: 'accounts', icon: Wallet, matches: ['/import'] },
  { to: '/transactions', labelKey: 'activity', icon: ArrowLeftRight },
  { to: '/insights', labelKey: 'insights', icon: ChartPie },
  { to: '/agent', labelKey: 'agent', icon: Sparkles },
  { to: '/cloud', labelKey: 'cloud', icon: Cloud },
  { to: '/account', labelKey: 'profile', icon: UserRound, matches: ['/security'] },
]

export function FloatingDock() {
  const { t } = useTranslation()
  const { pathname } = useLocation()

  // A route is active when the current path is the area itself, a child of it,
  // or one of the routes that belong to the area.
  function isActive(item: DockItem): boolean {
    const routes = [item.to, ...(item.matches ?? [])]
    return routes.some((route) =>
      route === '/' ? pathname === '/' : pathname === route || pathname.startsWith(`${route}/`),
    )
  }

  return (
    <nav className="dock" aria-label={t('app.dock.ariaLabel')}>
      <ul className="dock-inner">
        {ITEMS.map((item) => {
          const active = isActive(item)
          const label = t(`app.dock.${item.labelKey}`)
          const Icon = item.icon
          return (
            <li key={item.to} className="flex min-w-0 flex-1">
              <Link
                to={item.to}
                title={label}
                aria-current={active ? 'page' : undefined}
                className={`dock-item${active ? ' dock-item-active' : ''}`}
              >
                <Icon className="h-5 w-5" strokeWidth={active ? 2.4 : 1.9} aria-hidden="true" />
                <span className="dock-label">{label}</span>
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
