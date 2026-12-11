// Breadcrumbs for the topbar: the current area and the section it belongs to.
//
// They are derived from the navigation model, so a page never has to declare
// its own trail and a new entry is picked up automatically.
import { useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ChevronRight } from 'lucide-react'
import { useSession } from '../../session/SessionContext'
import { ADMIN_GROUP, findActiveEntry } from './navigation'

export function Breadcrumbs() {
  const { t } = useTranslation()
  const { can } = useSession()
  const { pathname } = useLocation()

  const entry = findActiveEntry(pathname, can('admin.access') ? [ADMIN_GROUP] : [])

  if (entry === null) {
    return <span className="truncate text-sm font-medium text-foreground">PAEONIA</span>
  }

  return (
    <nav aria-label={t('app.shell.breadcrumbs')} className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1.5 text-sm">
        <li className="hidden shrink-0 text-muted sm:block">{t(entry.group.labelKey)}</li>
        <li aria-hidden="true" className="hidden shrink-0 text-subtle sm:block">
          <ChevronRight className="h-3.5 w-3.5" />
        </li>
        <li className="min-w-0">
          <span className="block truncate font-medium text-foreground">{t(entry.item.labelKey)}</span>
        </li>
      </ol>
    </nav>
  )
}
