// Frequently used actions, kept to a slim row so they stay reachable without
// dominating the overview. Every entry leads to a page that really offers it.
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

export function QuickActions() {
  const { t } = useTranslation()

  const actions = [
    { to: '/accounts', label: t('app.dashboard.quickActions.addAccount') },
    { to: '/transactions', label: t('app.dashboard.quickActions.addTransaction') },
    { to: '/import', label: t('app.dashboard.quickActions.import') },
    { to: '/account', label: t('app.dashboard.quickActions.settings') },
    { to: '/security', label: t('app.dashboard.quickActions.security') },
  ]

  return (
    <section className="card flex flex-wrap items-center gap-2 p-3">
      <span className="ml-1 mr-2 text-xs font-medium uppercase tracking-wide text-subtle">
        {t('app.dashboard.quickActions.title')}
      </span>
      {actions.map((action) => (
        <Link key={action.to} to={action.to} className="btn btn-secondary btn-sm">
          {action.label}
        </Link>
      ))}
    </section>
  )
}
