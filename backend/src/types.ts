// Shared public API types and common backend context.
import type { Config } from './config.js'
import type { Db } from './common/db.js'
import type { Redis } from 'ioredis'
import type { Mailer } from './auth/mailer.js'
import type { RateLimiter } from './auth/rate-limit.js'

// The runtime context shared by all routes.
export interface AppContext {
  config: Config
  db: Db
  redis: Redis | null
  mailer: Mailer
  rateLimiter: RateLimiter
}

// The infrastructure a caller must supply to build the application. The mail
// transport and rate limiter are derived from configuration inside `buildApp`.
export type AppDependencies = Omit<AppContext, 'mailer' | 'rateLimiter'>

export interface PublicUser {
  id: string
  email: string
  displayName: string | null
  emailVerified: boolean
  createdAt: string
}

// Personal profile data of the person behind the account (step 02). Kept apart
// from the account identity: `displayName` is the public alias, these fields are
// the master data. Every value is optional and may be edited at any time.
export interface PublicProfile {
  firstName: string | null
  lastName: string | null
  locale: string | null
  country: string | null
  currency: string | null
  timezone: string | null
}

// Consent record (step 05). Required consents carry the moment of acceptance;
// the optional product consent is a separate flag.
export interface PublicConsent {
  termsAcceptedAt: string | null
  privacyAcceptedAt: string | null
  productUpdatesOptIn: boolean
}

// Cloud preferences (step 04). These express the user's intent for a future
// synchronisation service and are never a claim that it is active.
export interface PublicCloudPreferences {
  syncOptIn: boolean
  multiDeviceSync: boolean
}

// Account types cover every category a provider may report plus the manual
// categories a user can pick. `checking`, `savings` and `credit` map directly
// to the types the Tink data API reports (`CHECKING`, `SAVINGS`,
// `CREDIT_CARD`); the remaining values cover loan, investment and digital
// accounts as well as the manual categories.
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

// How an account came to exist. A manual account is fully usable on its own; a
// connected account is synchronised from a bank provider; an imported account
// was created from an uploaded file or statement.
export type AccountSource = 'manual' | 'connected' | 'imported'

export const ACCOUNT_SOURCES: readonly AccountSource[] = ['manual', 'connected', 'imported']

export interface PublicAccount {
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
  connectionStatus: PublicConnectionStatus | null
  archived: boolean
  createdAt: string
  updatedAt: string
}

export interface PublicTransaction {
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

// One CSV import attempt. It is a log of what happened — how many rows were
// booked, skipped as duplicates or rejected — and never carries the imported
// content itself. The account name is a snapshot so the entry stays readable
// after the account has been deleted.
export interface PublicImportRun {
  id: string
  accountId: string | null
  accountName: string | null
  fileName: string | null
  imported: number
  skipped: number
  failed: number
  createdAt: string
}

// --- Data management --------------------------------------------------------

// An honest inventory of the financial data an account holds. Every figure is
// counted on read from the user's own rows.
export interface PublicDataOverview {
  accounts: { total: number; active: number; archived: number }
  // The span of the recorded bookings, `YYYY-MM-DD`, or null when there are none.
  transactions: { total: number; firstBookedAt: string | null; lastBookedAt: string | null }
  imports: { total: number }
}

// The full transaction history as a CSV file. It travels inside the usual
// envelope so the client builds the download itself.
export interface PublicDataExport {
  fileName: string
  content: string
  rows: number
}

// What a data deletion removed, per record type.
export interface PublicDataDeletion {
  accounts: number
  transactions: number
  imports: number
}

// --- Open Banking -----------------------------------------------------------

export type OpenBankingMode = 'mock' | 'sandbox' | 'production'

export type PublicConnectionStatus = 'pending' | 'connected' | 'expired' | 'error' | 'revoked'

export type PublicSyncStatus = 'idle' | 'syncing' | 'ok' | 'error'

export interface PublicBankInstitution {
  id: string
  provider: string
  externalId: string
  name: string
  country: string | null
  logoUrl: string | null
}

export interface PublicBankConnection {
  id: string
  provider: string
  institution: PublicBankInstitution | null
  status: PublicConnectionStatus
  lastSyncedAt: string | null
  lastSyncStatus: PublicSyncStatus | null
  lastError: string | null
  consecutiveFailures: number
  accountCount: number
  createdAt: string
  updatedAt: string
}

export interface PublicBankingOverview {
  provider: string
  mode: OpenBankingMode
  // Whether the active provider is fully usable right now. The mock provider
  // is always usable; a real provider needs configured credentials.
  enabled: boolean
  connections: PublicBankConnection[]
}

export interface PublicSyncResult {
  connection: PublicBankConnection
  accountsImported: number
  accountsUpdated: number
  transactionsImported: number
  transactionsSkipped: number
}

// Dashboard aggregation. Everything is derived from the accounts and
// transactions on read, so the summary can never be stale.
export interface PublicDashboardPeriod {
  from: string
  to: string
  months: number
}

export interface PublicDashboardTotals {
  income: string
  expenses: string
  net: string
}

export interface PublicDashboardMonth {
  month: string
  income: string
  expenses: string
  net: string
}

export interface PublicDashboardCategory {
  category: string
  total: string
  count: number
}

// The balance at the end of every month, derived from the opening balances plus
// all bookings up to that month.
export interface PublicDashboardBalancePoint {
  month: string
  balance: string
}

// How often a detected recurring payment repeats.
export type PublicRecurringCadence = 'monthly' | 'quarterly' | 'yearly' | 'irregular'

// A payment that repeats with a roughly stable amount over several months.
// Detected deterministically from the bookings; nothing is predicted.
export interface PublicRecurringPayment {
  label: string
  category: string | null
  direction: 'income' | 'expense'
  // Signed average of the recurring amount, so the direction stays visible.
  averageAmount: string
  occurrences: number
  months: number
  lastAmount: string
  lastBookedAt: string
  cadence: PublicRecurringCadence
}

export interface PublicDashboardSummary {
  period: PublicDashboardPeriod
  // Currency the period figures are reported in. PAEONIA has no exchange
  // rates, so figures of different currencies are never added together.
  currency: string
  totals: PublicDashboardTotals
  monthly: PublicDashboardMonth[]
  categories: PublicDashboardCategory[]
  balance: PublicDashboardBalancePoint[]
  recurring: PublicRecurringPayment[]
}
