// Route guard that redirects unauthenticated users to the login page.
import { Navigate, Outlet } from 'react-router-dom'
import { useSession } from '../session/SessionContext'

export function RequireAuth() {
  const { user, loading } = useSession()

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center text-slate-500">
        Loading...
      </div>
    )
  }

  if (user === null) {
    return <Navigate to="/login" replace />
  }

  return <Outlet />
}
