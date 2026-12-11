// The application's information architecture.
//
// This model is the single source of truth for the shell: the sidebar renders
// it, the topbar derives its breadcrumbs and current-area label from it and the
// planned pages look up their own title here. An entry is only a normal link
// when a routed page really exists behind it; everything else is flagged
// `planned`, so the navigation never pretends an area is available.
import type { LucideIcon } from 'lucide-react'
import {
  ArrowLeftRight,
  ArrowRightLeft,
  BadgeCheck,
  Bell,
  ChartColumn,
  ChartLine,
  ChartPie,
  ChartSpline,
  Cloud,
  Database,
  FileSpreadsheet,
  FileText,
  Gauge,
  History,
  LayoutDashboard,
  Lightbulb,
  Plug,
  RefreshCw,
  Repeat,
  ScanSearch,
  Settings,
  ShieldCheck,
  Sparkles,
  Tags,
  Upload,
  UserRound,
  Wallet,
} from 'lucide-react'

export interface NavItem {
  // The route the entry leads to.
  to: string
  // Translation key under `app.shell.nav`.
  labelKey: string
  icon: LucideIcon
  // True when the area belongs to the target structure but has no page yet.
  planned?: boolean
}

export interface NavGroup {
  id: string
  // Translation key under `app.shell.groups`.
  labelKey: string
  items: readonly NavItem[]
}

export const NAV_GROUPS: readonly NavGroup[] = [
  {
    id: 'overview',
    labelKey: 'app.shell.groups.overview',
    items: [
      { to: '/', labelKey: 'app.shell.nav.dashboard', icon: LayoutDashboard },
      { to: '/overview', labelKey: 'app.shell.nav.overview', icon: ChartSpline, planned: true },
    ],
  },
  {
    id: 'finances',
    labelKey: 'app.shell.groups.finances',
    items: [
      { to: '/accounts', labelKey: 'app.shell.nav.accounts', icon: Wallet },
      { to: '/transactions', labelKey: 'app.shell.nav.transactions', icon: ArrowLeftRight },
      { to: '/transfers', labelKey: 'app.shell.nav.transfers', icon: ArrowRightLeft, planned: true },
      { to: '/recurring', labelKey: 'app.shell.nav.recurring', icon: Repeat, planned: true },
      { to: '/contracts', labelKey: 'app.shell.nav.contracts', icon: FileText, planned: true },
    ],
  },
  {
    id: 'analytics',
    labelKey: 'app.shell.groups.analytics',
    items: [
      { to: '/insights', labelKey: 'app.shell.nav.incomeExpenses', icon: ChartPie },
      { to: '/analytics/cashflow', labelKey: 'app.shell.nav.cashflow', icon: ChartLine, planned: true },
      { to: '/analytics/categories', labelKey: 'app.shell.nav.categories', icon: Tags, planned: true },
      { to: '/analytics/development', labelKey: 'app.shell.nav.development', icon: ChartColumn, planned: true },
      { to: '/analytics/reports', labelKey: 'app.shell.nav.reports', icon: FileSpreadsheet, planned: true },
    ],
  },
  {
    id: 'intelligence',
    labelKey: 'app.shell.groups.intelligence',
    items: [
      { to: '/agent', labelKey: 'app.shell.nav.agent', icon: Sparkles },
      { to: '/intelligence/insights', labelKey: 'app.shell.nav.insights', icon: Lightbulb, planned: true },
      { to: '/intelligence/analysis', labelKey: 'app.shell.nav.analysis', icon: ScanSearch, planned: true },
      { to: '/intelligence/data-quality', labelKey: 'app.shell.nav.dataQuality', icon: BadgeCheck, planned: true },
    ],
  },
  {
    id: 'importData',
    labelKey: 'app.shell.groups.importData',
    items: [
      { to: '/import', labelKey: 'app.shell.nav.import', icon: Upload },
      { to: '/import/history', labelKey: 'app.shell.nav.importHistory', icon: History, planned: true },
      { to: '/data', labelKey: 'app.shell.nav.dataManagement', icon: Database, planned: true },
    ],
  },
  {
    id: 'cloud',
    labelKey: 'app.shell.groups.cloud',
    items: [
      { to: '/cloud', labelKey: 'app.shell.nav.cloudOverview', icon: Cloud },
      { to: '/cloud/sync', labelKey: 'app.shell.nav.synchronization', icon: RefreshCw, planned: true },
      { to: '/cloud/services', labelKey: 'app.shell.nav.connectedServices', icon: Plug, planned: true },
    ],
  },
  {
    id: 'account',
    labelKey: 'app.shell.groups.account',
    items: [
      { to: '/account', labelKey: 'app.shell.nav.profile', icon: UserRound },
      { to: '/settings', labelKey: 'app.shell.nav.settings', icon: Settings, planned: true },
      { to: '/security', labelKey: 'app.shell.nav.security', icon: ShieldCheck },
      { to: '/notifications', labelKey: 'app.shell.nav.notifications', icon: Bell, planned: true },
    ],
  },
]

// The administration entry. It is only rendered for users who may access it.
export const ADMIN_GROUP: NavGroup = {
  id: 'administration',
  labelKey: 'app.shell.groups.administration',
  items: [{ to: '/admin', labelKey: 'app.shell.nav.administration', icon: Gauge }],
}

export interface ActiveNavEntry {
  group: NavGroup
  item: NavItem
}

// Whether a path belongs to a route: the route itself or anything below it.
function matches(pathname: string, route: string): boolean {
  if (route === '/') return pathname === '/'
  return pathname === route || pathname.startsWith(`${route}/`)
}

// The entry a path belongs to. The most specific route wins, so
// `/import/history` resolves to "Import History" rather than "Import".
export function findActiveEntry(
  pathname: string,
  extraGroups: readonly NavGroup[] = [],
): ActiveNavEntry | null {
  let best: { entry: ActiveNavEntry; specificity: number } | null = null

  for (const group of [...NAV_GROUPS, ...extraGroups]) {
    for (const item of group.items) {
      if (!matches(pathname, item.to)) continue
      const specificity = item.to === '/' ? 0 : item.to.length
      if (best === null || specificity > best.specificity) {
        best = { entry: { group, item }, specificity }
      }
    }
  }

  return best === null ? null : best.entry
}
