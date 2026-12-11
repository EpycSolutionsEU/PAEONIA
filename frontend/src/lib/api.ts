// HTTP client for the PAEONIA backend API.
//
// Every response uses a uniform envelope:
//   success: { success: true, data }
//   error:   { success: false, error, code, requestId }
// The session is carried in an httpOnly cookie, so all requests send
// credentials and no token is handled in the client.
import type {
  AuthenticationResponseJSON,
  PublicKeyCredentialCreationOptionsJSON,
  PublicKeyCredentialRequestOptionsJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/browser'
import i18n from '../i18n'

export type AccountType =
  | 'checking'
  | 'overnight'
  | 'savings'
  | 'credit'
  | 'business'
  | 'cash'
  | 'investment'
  | 'crypto'
  | 'digital'
  | 'loan'
  | 'other'

export const ACCOUNT_TYPES: readonly AccountType[] = [
  'checking',
  'overnight',
  'savings',
  'credit',
  'business',
  'cash',
  'investment',
  'crypto',
  'digital',
  'loan',
  'other',
]

// How an account came to exist: created by hand, synchronised from a bank
// provider or created from an imported file.
export type AccountSource = 'manual' | 'connected' | 'imported'

export interface User {
  id: string
  email: string
  displayName: string | null
  emailVerified: boolean
  createdAt: string
}

export interface Account {
  id: string
  name: string
  type: AccountType
  source: AccountSource
  currency: string
  openingBalance: string
  balance: string
  availableBalance: string | null
  iban: string | null
  ownerName: string | null
  institutionName: string | null
  institutionLogoUrl: string | null
  description: string | null
  bankConnectionId: string | null
  connectionStatus: ConnectionStatus | null
  archived: boolean
  createdAt: string
  updatedAt: string
}

export interface Transaction {
  id: string
  accountId: string
  bookedAt: string
  valueDate: string | null
  amount: string
  currency: string | null
  description: string | null
  counterparty: string | null
  counterpartyAccount: string | null
  category: string | null
  status: string | null
  source: string
  createdAt: string
  updatedAt: string
}

export interface ImportError {
  line: number
  message: string
}

export interface ImportResult {
  imported: number
  skipped: number
  failed: number
  errors: ImportError[]
}

// The formats the import recognises from the file's own signature. The client
// never declares the format: it is detected on the backend.
export type ImportFormat = 'csv' | 'pdf' | 'xlsx'

// One booking the importer recognised. The values are exactly what would be
// stored, so the interface never recomputes a figure.
export interface ImportPreviewRow {
  line: number
  bookedAt: string
  amount: string
  description: string | null
  counterparty: string | null
  category: string | null
}

// What a preview reports about an upload before anything is stored.
export interface ImportPreview {
  format: ImportFormat
  totalRows: number
  // True when more bookings were recognised than the preview returns.
  truncated: boolean
  rows: ImportPreviewRow[]
  errors: ImportError[]
}

// One recorded import attempt, as reported by the import history. The file
// name and the account name are optional: the account name is a snapshot that
// survives the account's deletion, and a pasted import has no file name.
export interface ImportRun {
  id: string
  accountId: string | null
  accountName: string | null
  fileName: string | null
  imported: number
  skipped: number
  failed: number
  createdAt: string
}

export interface LoginInput {
  email: string
  password: string
}

export interface RegisterInput {
  email: string
  password: string
  displayName?: string
  // The guided registration gathers everything before the account exists, so
  // the master data, the cloud preference and the consent travel with the
  // registration request and are written in a single transaction.
  firstName?: string
  lastName?: string
  locale?: string
  country?: string
  currency?: string
  timezone?: string
  syncOptIn?: boolean
  multiDeviceSync?: boolean
  acceptTerms?: boolean
  acceptPrivacy?: boolean
  productUpdatesOptIn?: boolean
}

// Personal master data of the person behind the account (step 02). Kept apart
// from the public display alias on the account itself.
export interface Profile {
  firstName: string | null
  lastName: string | null
  locale: string | null
  country: string | null
  currency: string | null
  timezone: string | null
}

export interface ProfileInput {
  displayName?: string | null
  firstName?: string | null
  lastName?: string | null
  locale?: string | null
  country?: string | null
  currency?: string | null
  timezone?: string | null
}

// Consent record (step 05). The required consents store the moment of
// acceptance; the optional product consent is a separate flag.
export interface Consent {
  termsAcceptedAt: string | null
  privacyAcceptedAt: string | null
  productUpdatesOptIn: boolean
}

// Cloud preferences (step 04). These express the intent for a future
// synchronisation service and are never a claim that it is active.
export interface CloudPreferences {
  syncOptIn: boolean
  multiDeviceSync: boolean
}

// The complete account view used by the review step and the account settings.
export interface ProfileOverview {
  user: User
  profile: Profile
  consent: Consent
  cloudPreferences: CloudPreferences
  registrationCompleted: boolean
  cloudSyncAvailable: boolean
}

// --- Authentication and account security ------------------------------------

export type TwoFactorMethod = 'totp' | 'email'

// The method actually used to answer a second-factor challenge. Backup codes
// are only ever used to complete a challenge, never as a preferred method.
export type SecondFactorMethod = TwoFactorMethod | 'backup'

export interface RegisterResult {
  user: User
  nextStep: string
  emailVerificationSent: boolean
}

// Returned by `/auth/login` when a second factor is required before the
// session is established.
export interface TwoFactorChallenge {
  mfaRequired: true
  challengeToken: string
  methods: TwoFactorMethod[]
  passkeys: number
}

export type LoginResult = { user: User } | TwoFactorChallenge

// Narrows a login response to the pending second-factor challenge.
export function isTwoFactorChallenge(result: LoginResult): result is TwoFactorChallenge {
  return 'mfaRequired' in result
}

export interface TwoFactorStatus {
  totpEnabled: boolean
  emailOtpEnabled: boolean
  preferredMethod: TwoFactorMethod | null
  backupCodesRemaining: number
  passkeys: number
}

export interface Passkey {
  id: string
  name: string | null
  deviceType: string | null
  backedUp: boolean
  createdAt: string
  lastUsedAt: string | null
}

export interface SessionDevice {
  id: string
  userAgent: string | null
  ipAddress: string | null
  label: string | null
  createdAt: string
  lastSeenAt: string
  expiresAt: string
  current: boolean
}

export interface PasswordResetInput {
  token: string
  password: string
}

export interface PasswordChangeInput {
  currentPassword: string
  newPassword: string
}

export interface EmailChangeInput {
  email: string
  password: string
}

export interface CreateAccountInput {
  name: string
  type?: AccountType
  currency?: string
  openingBalance?: string
  // Optional master data for a manually created account. A manual account works
  // on its own, without any bank connection.
  institutionName?: string | null
  iban?: string | null
  description?: string | null
}

export interface UpdateAccountInput {
  name?: string
  type?: AccountType
  currency?: string
  openingBalance?: string
  institutionName?: string | null
  iban?: string | null
  description?: string | null
  archived?: boolean
}

export interface CreateTransactionInput {
  accountId: string
  bookedAt: string
  amount: string
  description?: string | null
  counterparty?: string | null
  category?: string | null
}

export interface UpdateTransactionInput {
  bookedAt?: string
  amount?: string
  description?: string | null
  counterparty?: string | null
  category?: string | null
}

// The orderings the transaction list accepts for its bookings.
export type TransactionSort = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'

export const TRANSACTION_SORTS: readonly TransactionSort[] = [
  'date_desc',
  'date_asc',
  'amount_desc',
  'amount_asc',
]

export interface TransactionQuery {
  accountId?: string
  from?: string
  to?: string
  // Free-text search over description, counterparty and category.
  search?: string
  sort?: TransactionSort
  limit?: number
  offset?: number
}

// --- Open Banking -----------------------------------------------------------

// Which environment the active provider runs in. `mock` is the fully local
// provider, `sandbox` is the provider test environment, `production` talks to
// live bank connections.
export type OpenBankingMode = 'mock' | 'sandbox' | 'production'

// Lifecycle of a bank connection: awaiting authorization, usable, needing a
// renewed consent, failed or revoked.
export type ConnectionStatus = 'pending' | 'connected' | 'expired' | 'error' | 'revoked'

export type SyncStatus = 'idle' | 'syncing' | 'ok' | 'error'

export interface BankInstitution {
  id: string
  provider: string
  externalId: string
  name: string
  country: string | null
  logoUrl: string | null
}

export interface BankConnection {
  id: string
  provider: string
  institution: BankInstitution | null
  status: ConnectionStatus
  lastSyncedAt: string | null
  lastSyncStatus: SyncStatus | null
  lastError: string | null
  consecutiveFailures: number
  accountCount: number
  createdAt: string
  updatedAt: string
}

export interface BankingOverview {
  provider: string
  mode: OpenBankingMode
  // Whether the active provider is usable right now. The mock provider is
  // always usable; a real provider needs configured credentials.
  enabled: boolean
  connections: BankConnection[]
}

export interface SyncResult {
  connection: BankConnection
  accountsImported: number
  accountsUpdated: number
  transactionsImported: number
  transactionsSkipped: number
}

// --- Dashboard aggregation --------------------------------------------------

// The dashboard summary is derived on the backend from the user's own accounts
// and transactions. Amounts stay decimal strings so no precision is lost on the
// way to the client.
export interface DashboardPeriod {
  from: string
  to: string
  months: number
}

export interface DashboardTotals {
  income: string
  expenses: string
  net: string
}

export interface DashboardMonth {
  month: string
  income: string
  expenses: string
  net: string
}

export interface DashboardCategory {
  category: string
  total: string
  count: number
}

// The balance at the end of every month, derived from the opening balances plus
// every booking up to that month.
export interface DashboardBalancePoint {
  month: string
  balance: string
}

// How often a detected recurring payment repeats.
export type RecurringCadence = 'monthly' | 'quarterly' | 'yearly' | 'irregular'

// A payment that repeats with a roughly stable amount over several months.
// Detected on the backend from the bookings; nothing is predicted.
export interface RecurringPayment {
  label: string
  category: string | null
  direction: 'income' | 'expense'
  // Signed average of the recurring amount, so the direction stays visible.
  averageAmount: string
  occurrences: number
  months: number
  lastAmount: string
  lastBookedAt: string
  cadence: RecurringCadence
}

export interface DashboardSummary {
  period: DashboardPeriod
  // Currency the period figures are reported in. PAEONIA has no exchange rates,
  // so amounts of different currencies are never added together.
  currency: string
  totals: DashboardTotals
  monthly: DashboardMonth[]
  categories: DashboardCategory[]
  balance: DashboardBalancePoint[]
  recurring: RecurringPayment[]
}

// The analytics area returns the same deterministic aggregation as the
// dashboard, but with the category and recurring lists left untrimmed.
export type AnalyticsSummary = DashboardSummary

// --- Intelligence reports ---------------------------------------------------

// How a finding reads. It only colours the presentation.
export type InsightTone = 'positive' | 'neutral' | 'warning'

// One deterministic finding of the intelligence report. `code` selects the
// wording in the interface and `values` carries the figures it refers to, so
// the backend never invents prose and the interface never invents numbers.
export interface Insight {
  code: string
  tone: InsightTone
  values: Record<string, string>
}

export interface InsightsReport {
  period: DashboardPeriod
  currency: string
  transactionCount: number
  insights: Insight[]
}

// One expense category of the period, with its share and the previous period's
// total for the same category.
export interface AnalysisCategory {
  category: string
  total: string
  count: number
  // Share of the period's expenses, as a fraction (e.g. "0.42").
  share: string
  previousTotal: string
}

// The period compared against the one immediately before it.
export interface AnalysisReport {
  period: DashboardPeriod
  currency: string
  current: DashboardTotals
  previous: DashboardTotals
  change: { income: string | null; expenses: string | null; net: string | null }
  savingsRate: string | null
  average: DashboardTotals
  activeMonths: number
  monthly: DashboardMonth[]
  categories: AnalysisCategory[]
}

export type DataQualityStatus = 'good' | 'warning'

export interface DataQualityCheck {
  code: string
  status: DataQualityStatus
  count: number
  total: number
}

// An honest inventory of how complete the recorded data is, counted on read.
export interface DataQualityReport {
  transactions: number
  accounts: number
  checks: DataQualityCheck[]
  gapMonths: string[]
  imports: { total: number; failedRows: number }
}

// --- Data management --------------------------------------------------------

// An honest inventory of the financial data an account holds, counted on read.
export interface DataOverview {
  accounts: { total: number; active: number; archived: number }
  transactions: { total: number; firstBookedAt: string | null; lastBookedAt: string | null }
  imports: { total: number }
}

// The full transaction history as a CSV file. The content travels inside the
// usual envelope so the client builds the download itself.
export interface DataExport {
  fileName: string
  content: string
  rows: number
}

// What a data deletion removed, per record type.
export interface DataDeletion {
  accounts: number
  transactions: number
  imports: number
}

// --- Federated sign-in and access control -----------------------------------

export type ProviderKind = 'google' | 'github' | 'microsoft' | 'apple' | 'oidc'

// Minimal provider data exposed for the sign-in buttons.
export interface LoginProvider {
  slug: string
  displayName: string
  kind: ProviderKind
}

export interface LinkedIdentity {
  id: string
  providerId: string
  providerSlug: string
  providerName: string
  kind: string
  email: string | null
  createdAt: string
  lastLoginAt: string | null
}

export interface UserAccess {
  roles: string[]
  permissions: string[]
}

// --- Administration ---------------------------------------------------------

export interface AdminProvider {
  id: string
  slug: string
  displayName: string
  kind: ProviderKind
  enabled: boolean
  clientId: string
  scopes: string
  authorizationEndpoint: string
  tokenEndpoint: string
  userinfoEndpoint: string | null
  issuer: string | null
  hasClientSecret: boolean
  createdAt: string
  updatedAt: string
}

export interface ProviderPreset {
  kind: ProviderKind
  label: string
  authorizationEndpoint: string
  tokenEndpoint: string
  userinfoEndpoint: string | null
  issuer: string | null
  scopes: string
  usesFormPost: boolean
  emailFromIdToken: boolean
  description: string
}

export interface AdminPermission {
  key: string
  description: string | null
}

export interface AdminRole {
  id: string
  key: string
  name: string
  description: string | null
  isSystem: boolean
  permissions: string[]
}

export interface AdminUser {
  id: string
  email: string
  displayName: string | null
  emailVerified: boolean
  createdAt: string
  roles: Array<{ id: string; key: string; name: string }>
}

export interface CreateProviderInput {
  slug: string
  displayName: string
  kind: ProviderKind
  enabled: boolean
  clientId: string
  clientSecret?: string
  scopes?: string
  authorizationEndpoint?: string
  tokenEndpoint?: string
  userinfoEndpoint?: string | null
  issuer?: string | null
}

export interface UpdateProviderInput {
  displayName?: string
  enabled?: boolean
  clientId?: string
  clientSecret?: string
  scopes?: string
  authorizationEndpoint?: string
  tokenEndpoint?: string
  userinfoEndpoint?: string | null
  issuer?: string | null
}

export interface CreateRoleInput {
  key: string
  name: string
  description?: string | null
  permissions?: string[]
}

export interface UpdateRoleInput {
  name?: string
  description?: string | null
  permissions?: string[]
}

// --- PAEONIA Financial Agent -------------------------------------------------

// Whether a reasoning model is installed. While it is not, the agent reports
// itself as unavailable instead of faking an answer.
export interface AgentStatus {
  available: boolean
  model: string | null
  toolCount: number
}

export interface AgentMetric {
  label: string
  value: string
  unit?: string
}

export interface AgentTable {
  columns: string[]
  rows: string[][]
}

export interface AgentChartPoint {
  label: string
  value: string
}

export interface AgentChartSeries {
  name: string
  points: AgentChartPoint[]
}

export interface AgentChart {
  type: 'line' | 'bar'
  title?: string
  series: AgentChartSeries[]
}

// The controlled, structured part of an assistant answer. It is deliberately
// not arbitrary markup, so nothing can inject HTML into the interface.
export interface AgentMessagePayload {
  metrics?: AgentMetric[]
  table?: AgentTable
  chart?: AgentChart
  // The read-only tools that produced the answer, in call order.
  sources?: string[]
}

export type AgentRole = 'user' | 'assistant' | 'system'

export type AgentMessageStatus = 'complete' | 'error' | 'aborted' | 'pending'

export interface AgentMessage {
  id: string
  conversationId: string
  role: AgentRole
  content: string
  payload: AgentMessagePayload | null
  model: string | null
  status: AgentMessageStatus
  createdAt: string
}

export interface AgentConversation {
  id: string
  title: string | null
  archived: boolean
  messageCount: number
  createdAt: string
  updatedAt: string
}

export type AgentRunStatus = 'complete' | 'model_unavailable' | 'error'

// Error raised for any failed request, carrying the backend error code.
export class ApiError extends Error {
  readonly code: string
  readonly status: number
  readonly requestId: string | undefined

  constructor(message: string, code: string, status: number, requestId?: string) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.status = status
    this.requestId = requestId
  }
}

interface ApiSuccess<T> {
  success: true
  data: T
}

interface ApiErrorBody {
  success: false
  error: string
  code: string
  requestId: string
}

type QueryValue = string | number | undefined | null

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  query?: Record<string, QueryValue>
}

const API_BASE_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:3001'

// Invoked whenever the backend rejects a request as unauthenticated (401).
// The session layer uses it to drop a session that has expired.
let unauthorizedHandler: (() => void) | null = null

export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isApiSuccess(value: unknown): value is ApiSuccess<unknown> {
  return isRecord(value) && value.success === true
}

function isApiErrorBody(value: unknown): value is ApiErrorBody {
  return isRecord(value) && value.success === false && typeof value.error === 'string'
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body, query } = options
  const url = new URL(path, API_BASE_URL)

  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value === undefined || value === null || value === '') continue
      url.searchParams.set(key, String(value))
    }
  }

  const response = await fetch(url.toString(), {
    method,
    credentials: 'include',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  let payload: unknown = null
  const text = await response.text()
  if (text.length > 0) {
    try {
      payload = JSON.parse(text)
    } catch {
      payload = null
    }
  }

  if (isApiErrorBody(payload)) {
    if (response.status === 401) {
      unauthorizedHandler?.()
    }
    throw new ApiError(payload.error, payload.code, response.status, payload.requestId)
  }
  if (!response.ok) {
    throw new ApiError(
      i18n.t('common.error.http', { status: response.status }),
      'http_error',
      response.status,
    )
  }
  if (isApiSuccess(payload)) {
    return payload.data as T
  }
  throw new ApiError(
    i18n.t('common.error.unexpectedResponse'),
    'invalid_response',
    response.status,
  )
}

// Extracts a user-facing message from an unknown thrown value.
export function getErrorMessage(cause: unknown): string {
  if (cause instanceof ApiError) return cause.message
  if (cause instanceof Error) return cause.message
  return i18n.t('common.error.generic')
}

export const api = {
  register(input: RegisterInput): Promise<RegisterResult> {
    return request('/auth/register', { method: 'POST', body: input })
  },
  login(input: LoginInput): Promise<LoginResult> {
    return request('/auth/login', { method: 'POST', body: input })
  },
  logout(): Promise<{ ok: true }> {
    return request('/auth/logout', { method: 'POST' })
  },
  logoutAll(): Promise<{ ok: true; revoked: number }> {
    return request('/auth/logout/all', { method: 'POST' })
  },
  getSession(): Promise<{ authenticated: boolean; user: User | null }> {
    return request('/auth/session')
  },
  me(): Promise<{ user: User }> {
    return request('/auth/me')
  },

  // Profile, consent and cloud preferences (multi-step registration / settings)
  getProfile(): Promise<ProfileOverview> {
    return request('/auth/profile')
  },
  updateProfile(input: ProfileInput): Promise<{ user: User; profile: Profile }> {
    return request('/auth/profile', { method: 'PATCH', body: input })
  },
  updateCloudPreferences(input: CloudPreferences): Promise<{
    cloudPreferences: CloudPreferences
    cloudSyncAvailable: boolean
  }> {
    return request('/auth/preferences/cloud', { method: 'PUT', body: input })
  },
  completeRegistration(input: {
    acceptTerms: boolean
    acceptPrivacy: boolean
    productUpdatesOptIn: boolean
  }): Promise<ProfileOverview> {
    return request('/auth/registration/complete', { method: 'POST', body: input })
  },

  // Email verification
  verifyEmail(token: string): Promise<{ ok: true; user: User }> {
    return request('/auth/email/verify', { method: 'POST', body: { token } })
  },
  resendVerification(): Promise<{ ok: true; alreadyVerified: boolean }> {
    return request('/auth/email/verify/resend', { method: 'POST' })
  },

  // Password reset and change
  requestPasswordReset(email: string): Promise<{ ok: true }> {
    return request('/auth/password/forgot', { method: 'POST', body: { email } })
  },
  resetPassword(input: PasswordResetInput): Promise<{ ok: true }> {
    return request('/auth/password/reset', { method: 'POST', body: input })
  },
  changePassword(input: PasswordChangeInput): Promise<{ ok: true }> {
    return request('/auth/password/change', { method: 'POST', body: input })
  },

  // Email address change
  changeEmail(input: EmailChangeInput): Promise<{ ok: true; pendingEmail: string }> {
    return request('/auth/email/change', { method: 'POST', body: input })
  },
  confirmEmailChange(token: string): Promise<{ ok: true; user: User }> {
    return request('/auth/email/change/confirm', { method: 'POST', body: { token } })
  },

  // Two-factor authentication (management)
  getTwoFactor(): Promise<{ status: TwoFactorStatus }> {
    return request('/auth/2fa')
  },
  setupTotp(): Promise<{ secret: string; otpauthUri: string }> {
    return request('/auth/2fa/totp/setup', { method: 'POST' })
  },
  activateTotp(code: string): Promise<{ ok: true; backupCodes: string[] }> {
    return request('/auth/2fa/totp/activate', { method: 'POST', body: { code } })
  },
  disableTotp(password: string): Promise<{ ok: true; status: TwoFactorStatus }> {
    return request('/auth/2fa/totp/disable', { method: 'POST', body: { password } })
  },
  setEmailOtp(enabled: boolean, password: string): Promise<{ ok: true; status: TwoFactorStatus }> {
    return request('/auth/2fa/email', { method: 'POST', body: { enabled, password } })
  },
  regenerateBackupCodes(password: string): Promise<{ backupCodes: string[] }> {
    return request('/auth/2fa/backup-codes', { method: 'POST', body: { password } })
  },
  setPreferredMethod(
    method: TwoFactorMethod | null,
  ): Promise<{ ok: true; status: TwoFactorStatus }> {
    return request('/auth/2fa/preferred', { method: 'POST', body: { method } })
  },

  // Two-factor authentication (login challenge)
  sendTwoFactorEmail(challengeToken: string): Promise<{ ok: true; sentTo: string }> {
    return request('/auth/2fa/email/send', { method: 'POST', body: { challengeToken } })
  },
  completeTwoFactor(input: {
    challengeToken: string
    code: string
    method?: SecondFactorMethod
  }): Promise<{ user: User }> {
    return request('/auth/2fa/challenge', { method: 'POST', body: input })
  },

  // Passkeys (WebAuthn)
  listPasskeys(): Promise<{ passkeys: Passkey[] }> {
    return request('/auth/passkeys')
  },
  createPasskeyOptions(): Promise<{
    challengeId: string
    options: PublicKeyCredentialCreationOptionsJSON
  }> {
    return request('/auth/passkeys/options', { method: 'POST' })
  },
  registerPasskey(input: {
    challengeId: string
    response: RegistrationResponseJSON
    name?: string
  }): Promise<{ ok: true; passkeys: Passkey[] }> {
    return request('/auth/passkeys', { method: 'POST', body: input })
  },
  renamePasskey(id: string, name: string): Promise<{ ok: true }> {
    return request(`/auth/passkeys/${encodeURIComponent(id)}`, { method: 'PATCH', body: { name } })
  },
  deletePasskey(id: string): Promise<{ ok: true }> {
    return request(`/auth/passkeys/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },
  createPasskeyLoginOptions(email: string): Promise<{
    challengeId: string
    options: PublicKeyCredentialRequestOptionsJSON
  }> {
    return request('/auth/passkeys/login/options', { method: 'POST', body: { email } })
  },
  loginWithPasskey(input: {
    challengeId: string
    response: AuthenticationResponseJSON
  }): Promise<{ user: User }> {
    return request('/auth/passkeys/login', { method: 'POST', body: input })
  },

  // Sessions and devices
  listSessions(): Promise<{ sessions: SessionDevice[] }> {
    return request('/auth/sessions')
  },
  revokeOtherSessions(): Promise<{ ok: true; revoked: number }> {
    return request('/auth/sessions/others', { method: 'DELETE' })
  },
  renameSession(id: string, label: string | null): Promise<{ ok: true }> {
    return request(`/auth/sessions/${encodeURIComponent(id)}`, { method: 'PATCH', body: { label } })
  },
  revokeSession(id: string): Promise<{ ok: true }> {
    return request(`/auth/sessions/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  // Federated sign-in and access
  getAccess(): Promise<{ access: UserAccess }> {
    return request('/auth/access')
  },
  listLoginProviders(): Promise<{ providers: LoginProvider[] }> {
    return request('/auth/oauth/providers')
  },
  startOAuth(slug: string): Promise<{ authorizationUrl: string }> {
    return request(`/auth/oauth/${encodeURIComponent(slug)}/start`, { method: 'POST' })
  },
  startIdentityLink(slug: string): Promise<{ authorizationUrl: string }> {
    return request(`/auth/oauth/${encodeURIComponent(slug)}/link/start`, { method: 'POST' })
  },
  listIdentities(): Promise<{ identities: LinkedIdentity[] }> {
    return request('/auth/identities')
  },
  unlinkIdentity(id: string): Promise<{ ok: true }> {
    return request(`/auth/identities/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  // Administration
  getAdminMe(): Promise<{ user: User; access: UserAccess }> {
    return request('/admin/me')
  },
  listAdminProviders(): Promise<{ providers: AdminProvider[] }> {
    return request('/admin/providers')
  },
  getProviderPresets(): Promise<{ kinds: ProviderKind[]; presets: ProviderPreset[] }> {
    return request('/admin/providers/presets')
  },
  createProvider(input: CreateProviderInput): Promise<{ provider: AdminProvider }> {
    return request('/admin/providers', { method: 'POST', body: input })
  },
  updateProvider(id: string, input: UpdateProviderInput): Promise<{ provider: AdminProvider }> {
    return request(`/admin/providers/${encodeURIComponent(id)}`, { method: 'PATCH', body: input })
  },
  deleteProvider(id: string): Promise<{ ok: true }> {
    return request(`/admin/providers/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },
  listPermissions(): Promise<{ permissions: AdminPermission[] }> {
    return request('/admin/permissions')
  },
  listRoles(): Promise<{ roles: AdminRole[] }> {
    return request('/admin/roles')
  },
  createRole(input: CreateRoleInput): Promise<{ role: AdminRole }> {
    return request('/admin/roles', { method: 'POST', body: input })
  },
  updateRole(id: string, input: UpdateRoleInput): Promise<{ role: AdminRole }> {
    return request(`/admin/roles/${encodeURIComponent(id)}`, { method: 'PATCH', body: input })
  },
  deleteRole(id: string): Promise<{ ok: true }> {
    return request(`/admin/roles/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },
  listAdminUsers(search?: string): Promise<{ users: AdminUser[] }> {
    return request('/admin/users', { query: { search } })
  },
  grantRole(userId: string, roleKey: string): Promise<{ ok: true }> {
    return request(`/admin/users/${encodeURIComponent(userId)}/roles`, {
      method: 'POST',
      body: { roleKey },
    })
  },
  revokeRole(userId: string, roleId: string): Promise<{ ok: true }> {
    return request(
      `/admin/users/${encodeURIComponent(userId)}/roles/${encodeURIComponent(roleId)}`,
      { method: 'DELETE' },
    )
  },

  // Dashboard
  getDashboard(months?: number): Promise<{ summary: DashboardSummary }> {
    return request('/dashboard', { query: { months } })
  },

  // Analysis over the same aggregation, with the full category and recurring
  // lists instead of the dashboard's compact view.
  getAnalytics(months?: number): Promise<{ summary: AnalyticsSummary }> {
    return request('/analytics', { query: { months } })
  },

  // Intelligence reports. Each is derived deterministically on the backend from
  // the user's own bookings; no model is involved.
  getInsights(months?: number): Promise<{ report: InsightsReport }> {
    return request('/intelligence/insights', { query: { months } })
  },
  getAnalysis(months?: number): Promise<{ report: AnalysisReport }> {
    return request('/intelligence/analysis', { query: { months } })
  },
  getDataQuality(): Promise<{ report: DataQualityReport }> {
    return request('/intelligence/data-quality')
  },

  // PAEONIA Financial Agent. The agent is read-only: these routes read and
  // manage the conversations and drive the agent, but never change financial
  // data.
  getAgentStatus(): Promise<AgentStatus> {
    return request('/agent/status')
  },
  listAgentConversations(includeArchived = false): Promise<{ conversations: AgentConversation[] }> {
    return request('/agent/conversations', {
      query: { includeArchived: includeArchived ? 'true' : undefined },
    })
  },
  createAgentConversation(title?: string | null): Promise<{ conversation: AgentConversation }> {
    return request('/agent/conversations', { method: 'POST', body: { title: title ?? null } })
  },
  getAgentConversation(
    id: string,
  ): Promise<{ conversation: AgentConversation; messages: AgentMessage[] }> {
    return request(`/agent/conversations/${encodeURIComponent(id)}`)
  },
  updateAgentConversation(
    id: string,
    input: { title?: string | null; archived?: boolean },
  ): Promise<{ conversation: AgentConversation }> {
    return request(`/agent/conversations/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: input,
    })
  },
  deleteAgentConversation(id: string): Promise<{ ok: true }> {
    return request(`/agent/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },
  // Sends a user message and returns the stored message, the agent's reply and
  // the run status. The active interface language travels with the request so
  // the answer is written in the language the user is reading. When no model is
  // installed the reply says so honestly.
  sendAgentMessage(
    id: string,
    content: string,
    locale?: string,
  ): Promise<{
    message: AgentMessage
    reply: AgentMessage
    status: AgentRunStatus
    sources: string[]
  }> {
    return request(`/agent/conversations/${encodeURIComponent(id)}/messages`, {
      method: 'POST',
      body: { content, locale },
    })
  },

  listAccounts(): Promise<{ accounts: Account[] }> {
    return request('/accounts')
  },
  createAccount(input: CreateAccountInput): Promise<{ account: Account }> {
    return request('/accounts', { method: 'POST', body: input })
  },
  getAccount(id: string): Promise<{ account: Account }> {
    return request(`/accounts/${encodeURIComponent(id)}`)
  },
  updateAccount(id: string, input: UpdateAccountInput): Promise<{ account: Account }> {
    return request(`/accounts/${encodeURIComponent(id)}`, { method: 'PATCH', body: input })
  },
  deleteAccount(id: string): Promise<{ ok: true }> {
    return request(`/accounts/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  // Open banking: institutions, connections and synchronisation.
  getBankingOverview(): Promise<{ overview: BankingOverview }> {
    return request('/banking/overview')
  },
  listBankInstitutions(): Promise<{ institutions: BankInstitution[] }> {
    return request('/banking/institutions')
  },
  // Starts the authorization flow for an institution; the returned URL is the
  // one the user has to visit to grant read-only access.
  createBankConnection(institutionId: string): Promise<{
    connection: BankConnection
    authorizationUrl: string
  }> {
    return request('/banking/connections', { method: 'POST', body: { institutionId } })
  },
  getBankConnection(id: string): Promise<{ connection: BankConnection }> {
    return request(`/banking/connections/${encodeURIComponent(id)}`)
  },
  // Re-starts the authorization for an existing connection, for example after
  // the bank consent expired. Returns the URL the user has to visit again.
  reauthorizeBankConnection(id: string): Promise<{
    connection: BankConnection
    authorizationUrl: string
  }> {
    return request(`/banking/connections/${encodeURIComponent(id)}/reauthorize`, { method: 'POST' })
  },
  syncBankConnection(id: string): Promise<{ result: SyncResult }> {
    return request(`/banking/connections/${encodeURIComponent(id)}/sync`, { method: 'POST' })
  },
  revokeBankConnection(id: string): Promise<{ ok: true }> {
    return request(`/banking/connections/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  listTransactions(query: TransactionQuery = {}): Promise<{ transactions: Transaction[]; total: number }> {
    return request('/transactions', {
      query: {
        accountId: query.accountId,
        from: query.from,
        to: query.to,
        search: query.search,
        sort: query.sort,
        limit: query.limit,
        offset: query.offset,
      },
    })
  },
  createTransaction(input: CreateTransactionInput): Promise<{ transaction: Transaction }> {
    return request('/transactions', { method: 'POST', body: input })
  },
  getTransaction(id: string): Promise<{ transaction: Transaction }> {
    return request(`/transactions/${encodeURIComponent(id)}`)
  },
  updateTransaction(id: string, input: UpdateTransactionInput): Promise<{ transaction: Transaction }> {
    return request(`/transactions/${encodeURIComponent(id)}`, { method: 'PATCH', body: input })
  },
  deleteTransaction(id: string): Promise<{ ok: true }> {
    return request(`/transactions/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },

  // Import: a statement file (CSV, PDF or XLSX) is read first and reported
  // without being stored. The commit reads the same bytes again and stores the
  // recognised bookings, so nothing has to be held on the server in between.
  importPreview(content: string): Promise<ImportPreview> {
    return request('/import/preview', { method: 'POST', body: { content } })
  },
  importCommit(input: {
    accountId: string
    content: string
    fileName?: string
  }): Promise<ImportResult> {
    return request('/import/commit', { method: 'POST', body: input })
  },
  listImportHistory(
    query: { limit?: number; offset?: number } = {},
  ): Promise<{ runs: ImportRun[]; total: number }> {
    return request('/import/history', { query: { limit: query.limit, offset: query.offset } })
  },

  // Data management: the inventory, the export and the one deletion.
  getDataOverview(): Promise<{ overview: DataOverview }> {
    return request('/data/overview')
  },
  exportData(): Promise<DataExport> {
    return request('/data/export')
  },
  deleteAllData(): Promise<{ deleted: DataDeletion }> {
    return request('/data', { method: 'DELETE', body: { confirm: true } })
  },
}
