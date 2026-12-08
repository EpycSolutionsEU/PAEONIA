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

export type AccountType =
  | 'checking'
  | 'savings'
  | 'cash'
  | 'credit'
  | 'investment'
  | 'other'

export const ACCOUNT_TYPES: readonly AccountType[] = [
  'checking',
  'savings',
  'cash',
  'credit',
  'investment',
  'other',
]

export interface PublicAccount {
  id: string
  name: string
  type: AccountType
  currency: string
  openingBalance: string
  balance: string
  archived: boolean
  createdAt: string
  updatedAt: string
}

export interface PublicTransaction {
  id: string
  accountId: string
  bookedAt: string
  amount: string
  description: string | null
  counterparty: string | null
  category: string | null
  createdAt: string
  updatedAt: string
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

export interface PublicDashboardSummary {
  period: PublicDashboardPeriod
  totals: PublicDashboardTotals
  monthly: PublicDashboardMonth[]
  categories: PublicDashboardCategory[]
}
