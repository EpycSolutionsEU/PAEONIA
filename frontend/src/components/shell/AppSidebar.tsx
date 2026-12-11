// The primary navigation: a permanent sidebar on large screens and, below the
// `lg` breakpoint, the content of the slide-in drawer.
//
// The sidebar is deliberately dark violet in both themes, so it stays the
// application's brand anchor instead of following the surface theme. It can be
// collapsed to an icon rail, and that choice is remembered across sessions.
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { PanelLeft, PanelLeftClose, X } from 'lucide-react'
import { BrandMark } from '../BrandMark'
import { PaeoniaSymbol } from '../brand/PaeoniaSymbol'
import { useSession } from '../../session/SessionContext'
import { ADMIN_GROUP, NAV_GROUPS, findActiveEntry } from './navigation'
import type { NavGroup, NavItem } from './navigation'

interface SidebarNavProps {
  // Renders the icon rail instead of the labelled navigation.
  collapsed: boolean
  // Collapse toggle; omitted for the mobile drawer, which has no rail state.
  onToggleCollapsed?: () => void
  // Called after a navigation so the mobile drawer can close itself.
  onNavigate?: () => void
  // Close action for the mobile drawer.
  onClose?: () => void
}

// The persistent sidebar for large screens. It keeps its own width and stays
// in place while the content scrolls.
export function AppSidebar({
  collapsed,
  onToggleCollapsed,
}: {
  collapsed: boolean
  onToggleCollapsed: () => void
}) {
  return (
    <aside
      className={`sticky top-0 hidden h-dvh shrink-0 border-r border-sidebar-border transition-[width] duration-200 lg:block ${
        collapsed ? 'w-[4.5rem]' : 'w-[16rem]'
      }`}
    >
      <SidebarNav collapsed={collapsed} onToggleCollapsed={onToggleCollapsed} />
    </aside>
  )
}

export function SidebarNav({ collapsed, onToggleCollapsed, onNavigate, onClose }: SidebarNavProps) {
  const { t } = useTranslation()
  const { can } = useSession()
  const { pathname } = useLocation()

  const extraGroups = can('admin.access') ? [ADMIN_GROUP] : []
  const groups: NavGroup[] = [...NAV_GROUPS, ...extraGroups]
  const active = findActiveEntry(pathname, extraGroups)

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div
        className={`flex items-center gap-2 py-4 ${collapsed ? 'justify-center px-2' : 'justify-between px-4'}`}
      >
        <Link
          to="/"
          onClick={onNavigate}
          aria-label="PAEONIA"
          className="rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/70"
        >
          {collapsed ? (
            <PaeoniaSymbol size={22} />
          ) : (
            <BrandMark size="sm" className="text-sidebar-foreground" />
          )}
        </Link>
        {onClose !== undefined && (
          <button
            type="button"
            onClick={onClose}
            aria-label={t('app.shell.closeNavigation')}
            className="rounded-lg p-1.5 text-sidebar-muted transition-colors hover:bg-sidebar-raised hover:text-sidebar-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-secondary/70"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      <nav
        aria-label={t('app.shell.sidebarAria')}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-2"
      >
        <ul className="space-y-4">
          {groups.map((group) => (
            <li key={group.id}>
              {collapsed ? (
                <div className="mx-auto mb-1.5 h-px w-6 bg-sidebar-border" aria-hidden="true" />
              ) : (
                <p className="sidebar-group-label mb-1.5">{t(group.labelKey)}</p>
              )}
              <ul className="space-y-0.5">
                {group.items.map((item) => (
                  <li key={item.to}>
                    <NavRow
                      item={item}
                      active={active?.item.to === item.to}
                      collapsed={collapsed}
                      onNavigate={onNavigate}
                    />
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      </nav>

      {onToggleCollapsed !== undefined && (
        <div className="border-t border-sidebar-border p-2">
          <button
            type="button"
            onClick={onToggleCollapsed}
            title={t(collapsed ? 'app.shell.expandSidebar' : 'app.shell.collapseSidebar')}
            aria-label={t(collapsed ? 'app.shell.expandSidebar' : 'app.shell.collapseSidebar')}
            className={`sidebar-link w-full ${collapsed ? 'sidebar-link-collapsed' : ''}`}
          >
            {collapsed ? (
              <PanelLeft className="h-[1.125rem] w-[1.125rem] shrink-0" aria-hidden="true" />
            ) : (
              <>
                <PanelLeftClose className="h-[1.125rem] w-[1.125rem] shrink-0" aria-hidden="true" />
                <span className="truncate">{t('app.shell.collapseSidebar')}</span>
              </>
            )}
          </button>
        </div>
      )}
    </div>
  )
}

interface NavRowProps {
  item: NavItem
  active: boolean
  collapsed: boolean
  onNavigate?: () => void
}

function NavRow({ item, active, collapsed, onNavigate }: NavRowProps) {
  const { t } = useTranslation()
  const label = t(item.labelKey)
  const Icon = item.icon

  // In the rail the label is gone, so the badge becomes a dot and the full
  // label — with its state — moves into the tooltip.
  const title = collapsed
    ? item.planned
      ? `${label} · ${t('app.shell.planned')}`
      : label
    : undefined

  const classes = [
    'sidebar-link',
    active ? 'sidebar-link-active' : '',
    collapsed ? 'sidebar-link-collapsed' : '',
    item.planned === true && !active ? 'text-sidebar-subtle' : '',
  ]
    .filter((value) => value.length > 0)
    .join(' ')

  return (
    <Link
      to={item.to}
      onClick={onNavigate}
      title={title}
      aria-current={active ? 'page' : undefined}
      className={classes}
    >
      <Icon
        className="h-[1.125rem] w-[1.125rem] shrink-0"
        strokeWidth={active ? 2.2 : 1.8}
        aria-hidden="true"
      />
      {!collapsed && <span className="truncate">{label}</span>}
      {!collapsed && item.planned === true && (
        <span className="ml-auto shrink-0 rounded-full bg-sidebar-raised px-1.5 py-0.5 text-[0.625rem] font-semibold uppercase tracking-wide text-sidebar-subtle">
          {t('app.shell.planned')}
        </span>
      )}
      {collapsed && item.planned === true && (
        <span
          aria-hidden="true"
          className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-sidebar-subtle"
        />
      )}
    </Link>
  )
}
