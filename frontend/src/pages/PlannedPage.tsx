// A placeholder for areas that belong to the target information architecture
// but are not implemented yet.
//
// It states that plainly instead of showing invented figures or controls that
// do nothing, so the interface never claims a feature exists before it does.
// The title is looked up from the navigation model by the current route.
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { ADMIN_GROUP, findActiveEntry } from '../components/shell/navigation'
import { useSession } from '../session/SessionContext'

export function PlannedPage() {
  const { t } = useTranslation()
  const { can } = useSession()
  const { pathname } = useLocation()

  const entry = findActiveEntry(pathname, can('admin.access') ? [ADMIN_GROUP] : [])
  const title = entry === null ? t('app.plannedPage.title') : t(entry.item.labelKey)

  return (
    <div className="mx-auto max-w-2xl">
      <div className="card p-6 sm:p-8">
        <span className="badge bg-surface-muted text-muted">{t('app.shell.planned')}</span>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-foreground">{title}</h1>
        <p className="mt-2 text-sm text-muted">{t('app.plannedPage.body')}</p>
        <Link to="/" className="btn btn-secondary btn-sm mt-6">
          {t('app.plannedPage.back')}
        </Link>
      </div>
    </div>
  )
}
