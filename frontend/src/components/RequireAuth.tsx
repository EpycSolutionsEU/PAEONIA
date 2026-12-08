// Route guard that redirects unauthenticated users to the login page.
import { Navigate, Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useSession } from '../session/SessionContext'
import { LoadingState } from './auth/LoadingState'

export function RequireAuth() {
  const { t } = useTranslation()
  const { user, loading } = useSession()

  if (loading) {
    return <LoadingState label={t('app.loading.workspace')} />
  }

  if (user === null) {
    return <Navigate to="/login" replace />
  }

  return <Outlet />
}
