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
