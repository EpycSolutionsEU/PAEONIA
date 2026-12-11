// Route table for the application.
import { Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from './components/AppLayout'
import { RequireAdmin } from './components/RequireAdmin'
import { RequireAuth } from './components/RequireAuth'
import { LoadingState } from './components/auth/LoadingState'
import { useSession } from './session/SessionContext'
import { AccountsPage } from './pages/AccountsPage'
import { AccountDetailPage } from './pages/AccountDetailPage'
import { AccountPage } from './pages/AccountPage'
import { AdminLayout } from './pages/admin/AdminLayout'
import { AdminProvidersPage } from './pages/admin/AdminProvidersPage'
import { AdminRolesPage } from './pages/admin/AdminRolesPage'
import { AdminUsersPage } from './pages/admin/AdminUsersPage'
import { AgentPage } from './pages/AgentPage'
import { ConfirmEmailPage } from './pages/ConfirmEmailPage'
import { CloudPage } from './pages/CloudPage'
import { DashboardPage } from './pages/DashboardPage'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage'
import { ImportPage } from './pages/ImportPage'
import { InsightsPage } from './pages/InsightsPage'
import { LoginPage } from './pages/LoginPage'
import { MfaChallengePage } from './pages/MfaChallengePage'
import { OauthCallbackPage } from './pages/OauthCallbackPage'
import { RegisterPage } from './pages/RegisterPage'
import { ResetPasswordPage } from './pages/ResetPasswordPage'
import { SecurityPage } from './pages/SecurityPage'
import { TransactionsPage } from './pages/TransactionsPage'
import { VerifyEmailPage } from './pages/VerifyEmailPage'

// Sends unknown routes to the dashboard when signed in, otherwise to login.
function HomeRedirect() {
  const { user, loading } = useSession()

  if (loading) {
    return <LoadingState />
  }

  return <Navigate to={user !== null ? '/' : '/login'} replace />
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route path="/mfa" element={<MfaChallengePage />} />
      <Route path="/oauth/callback" element={<OauthCallbackPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="/verify-email" element={<VerifyEmailPage />} />
      <Route path="/confirm-email" element={<ConfirmEmailPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="accounts" element={<AccountsPage />} />
          <Route path="accounts/:id" element={<AccountDetailPage />} />
          <Route path="transactions" element={<TransactionsPage />} />
          <Route path="insights" element={<InsightsPage />} />
          <Route path="agent" element={<AgentPage />} />
          <Route path="cloud" element={<CloudPage />} />
          <Route path="import" element={<ImportPage />} />
          <Route path="account" element={<AccountPage />} />
          <Route path="security" element={<SecurityPage />} />
        </Route>
      </Route>
      <Route element={<RequireAdmin />}>
        <Route element={<AppLayout />}>
          <Route path="admin" element={<AdminLayout />}>
            <Route index element={<AdminProvidersPage />} />
            <Route path="roles" element={<AdminRolesPage />} />
            <Route path="users" element={<AdminUsersPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<HomeRedirect />} />
    </Routes>
  )
}
