// Route guard for the administration area.
//
// It resolves the session and the effective permissions before rendering, and
// only admits users that hold the `admin.access` permission. The backend
// enforces the same permission on every admin route, so this guard is a
// convenience that keeps the UI honest rather than the security boundary.
import { Navigate, Outlet } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useSession } from '../session/SessionContext'
import { LoadingState } from './auth/LoadingState'

export function RequireAdmin() {
  const { t } = useTranslation()
  const { user, loading, accessReady, can } = useSession()

  if (loading) {
    return <LoadingState label={t('app.loading.workspace')} />
  }

  if (user === null) {
    return <Navigate to="/login" replace />
  }

  if (!accessReady) {
    return <LoadingState label={t('app.loading.permissions')} />
  }

  if (!can('admin.access')) {
    return <Navigate to="/" replace />
  }

  return <Outlet />
}
