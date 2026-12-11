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
import { AnalyticsCashflowPage } from './pages/AnalyticsCashflowPage'
import { AnalyticsCategoriesPage } from './pages/AnalyticsCategoriesPage'
import { AnalyticsDevelopmentPage } from './pages/AnalyticsDevelopmentPage'
import { AnalyticsRecurringPage } from './pages/AnalyticsRecurringPage'
import { ConfirmEmailPage } from './pages/ConfirmEmailPage'
import { CloudPage } from './pages/CloudPage'
import { DashboardPage } from './pages/DashboardPage'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage'
import { ImportPage } from './pages/ImportPage'
import { ImportHistoryPage } from './pages/ImportHistoryPage'
import { DataPage } from './pages/DataPage'
import { InsightsPage } from './pages/InsightsPage'
import { IntelligenceAnalysisPage } from './pages/intelligence/IntelligenceAnalysisPage'
import { IntelligenceDataQualityPage } from './pages/intelligence/IntelligenceDataQualityPage'
import { IntelligenceInsightsPage } from './pages/intelligence/IntelligenceInsightsPage'
import { LoginPage } from './pages/LoginPage'
import { MfaChallengePage } from './pages/MfaChallengePage'
import { NotificationsPage } from './pages/NotificationsPage'
import { OauthCallbackPage } from './pages/OauthCallbackPage'
import { OverviewPage } from './pages/OverviewPage'
import { PlannedPage } from './pages/PlannedPage'
import { RegisterPage } from './pages/RegisterPage'
import { ResetPasswordPage } from './pages/ResetPasswordPage'
import { SecurityPage } from './pages/SecurityPage'
import { SettingsPage } from './pages/SettingsPage'
import { SettingsLayout } from './pages/settings/SettingsLayout'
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
          {/* Overview */}
          <Route path="overview" element={<OverviewPage />} />
          {/* Finances */}
          <Route path="accounts" element={<AccountsPage />} />
          <Route path="accounts/:id" element={<AccountDetailPage />} />
          <Route path="transactions" element={<TransactionsPage />} />
          <Route path="transfers" element={<PlannedPage />} />
          <Route path="recurring" element={<AnalyticsRecurringPage />} />
          <Route path="contracts" element={<PlannedPage />} />
          {/* Analytics */}
          <Route path="insights" element={<InsightsPage />} />
          <Route path="analytics/cashflow" element={<AnalyticsCashflowPage />} />
          <Route path="analytics/categories" element={<AnalyticsCategoriesPage />} />
          <Route path="analytics/development" element={<AnalyticsDevelopmentPage />} />
          <Route path="analytics/reports" element={<PlannedPage />} />
          {/* Intelligence */}
          <Route path="agent" element={<AgentPage />} />
          <Route path="intelligence/insights" element={<IntelligenceInsightsPage />} />
          <Route path="intelligence/analysis" element={<IntelligenceAnalysisPage />} />
          <Route path="intelligence/data-quality" element={<IntelligenceDataQualityPage />} />
          {/* Import & data */}
          <Route path="import" element={<ImportPage />} />
          <Route path="import/history" element={<ImportHistoryPage />} />
          <Route path="data" element={<DataPage />} />
          {/* Cloud */}
          <Route path="cloud" element={<CloudPage />} />
          <Route path="cloud/sync" element={<PlannedPage />} />
          <Route path="cloud/services" element={<PlannedPage />} />
          {/* Settings — a single sidebar entry, sorted into tabs on the page */}
          <Route path="settings" element={<SettingsLayout />}>
            <Route index element={<SettingsPage />} />
            <Route path="profile" element={<AccountPage />} />
            <Route path="security" element={<SecurityPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
          </Route>
          {/* The former top-level settings routes now lead into the tabs. */}
          <Route path="account" element={<Navigate to="/settings/profile" replace />} />
          <Route path="security" element={<Navigate to="/settings/security" replace />} />
          <Route path="notifications" element={<Navigate to="/settings/notifications" replace />} />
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
