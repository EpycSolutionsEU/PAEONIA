// Mapping from database rows to public API objects.
//
// Database column names are snake_case; API fields are camelCase. Numeric values
// are returned as strings to preserve exact decimal precision.
import type {
  AccountType,
  PublicAccount,
  PublicTransaction,
  PublicUser,
} from '../types.js'

export interface UserRow {
  id: string
  email: string
  display_name: string | null
  email_verified: boolean
  created_at: Date
}

export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    emailVerified: row.email_verified,
    createdAt: row.created_at.toISOString(),
  }
}

export interface AccountRow {
  id: string
  name: string
  type: string
  currency: string
  opening_balance: string
  balance: string
  archived: boolean
  created_at: Date
  updated_at: Date
}

export function toPublicAccount(row: AccountRow): PublicAccount {
  return {
    id: row.id,
    name: row.name,
    type: row.type as AccountType,
    currency: row.currency,
    openingBalance: row.opening_balance,
    balance: row.balance,
    archived: row.archived,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  }
}

export interface TransactionRow {
  id: string
  account_id: string
  booked_at: Date | string
  amount: string
  description: string | null
  counterparty: string | null
  category: string | null
  created_at: Date
  updated_at: Date
}

export function toPublicTransaction(row: TransactionRow): PublicTransaction {
  return {
    id: row.id,
    accountId: row.account_id,
    bookedAt: toDateString(row.booked_at),
    amount: row.amount,
    description: row.description,
    counterparty: row.counterparty,
    category: row.category,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  }
}

// A DATE column may be returned as a string or a Date depending on the driver
// configuration; both are normalized to `YYYY-MM-DD`.
function toDateString(value: Date | string): string {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10)
  }
  return String(value).slice(0, 10)
}
