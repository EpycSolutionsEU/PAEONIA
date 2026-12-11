// Notifications: an honest home for a system that does not exist yet.
//
// PAEONIA has no notification system, and this page says so plainly instead of
// showing a feed that would always be empty. It also names what is sent today
// (the sign-in e-mails) so the page is not simply a blank placeholder.
import { useTranslation } from 'react-i18next'
import { Activity, Bell, CalendarClock, Mail, ShieldAlert } from 'lucide-react'
import { Panel } from '../components/dashboard/Panel'

export function NotificationsPage() {
  const { t } = useTranslation()

  return (
    <div className="space-y-6">
      <header>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
          {t('app.notifications.title')}
        </h1>
        <p className="mt-1.5 text-sm text-muted">{t('app.notifications.subtitle')}</p>
      </header>

      <Panel
        title={t('app.notifications.status.title')}
        action={
          <span className="badge badge-warning">{t('app.notifications.status.unavailable')}</span>
        }
      >
        <p className="text-sm text-muted">{t('app.notifications.status.description')}</p>
        <ul className="mt-4 space-y-3 text-sm text-muted">
          <li className="flex items-start gap-3">
            <Bell className="mt-0.5 h-4 w-4 shrink-0 text-warning" aria-hidden="true" />
            <span>{t('app.notifications.status.noFeed')}</span>
          </li>
          <li className="flex items-start gap-3">
            <Mail className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>{t('app.notifications.status.today')}</span>
          </li>
        </ul>
      </Panel>

      <Panel
        title={t('app.notifications.later.title')}
        description={t('app.notifications.later.description')}
      >
        <ul className="space-y-3 text-sm text-muted">
          <li className="flex items-start gap-3">
            <Activity className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>{t('app.notifications.later.activity')}</span>
          </li>
          <li className="flex items-start gap-3">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>{t('app.notifications.later.security')}</span>
          </li>
          <li className="flex items-start gap-3">
            <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
            <span>{t('app.notifications.later.reminders')}</span>
          </li>
        </ul>
      </Panel>
    </div>
  )
}
