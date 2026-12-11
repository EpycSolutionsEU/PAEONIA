// Mapping from database rows to public API objects.
//
// Database column names are snake_case; API fields are camelCase. Numeric values
// are returned as strings to preserve exact decimal precision.
import type {
  AccountSource,
  AccountType,
  PublicAccount,
  PublicBankConnection,
  PublicBankInstitution,
  PublicCloudPreferences,
  PublicConnectionStatus,
  PublicConsent,
  PublicImportRun,
  PublicProfile,
  PublicSyncStatus,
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
  source: string
  currency: string
  opening_balance: string
  balance: string
  available_balance: string | null
  iban: string | null
  owner_name: string | null
  institution_name: string | null
  institution_logo_url: string | null
  description: string | null
  bank_connection_id: string | null
  connection_status: string | null
  archived: boolean
  created_at: Date
  updated_at: Date
}

export function toPublicAccount(row: AccountRow): PublicAccount {
  return {
    id: row.id,
    name: row.name,
    type: row.type as AccountType,
    source: row.source as AccountSource,
    currency: row.currency,
    openingBalance: row.opening_balance,
    balance: row.balance,
    availableBalance: row.available_balance,
    iban: row.iban,
    ownerName: row.owner_name,
    institutionName: row.institution_name,
    institutionLogoUrl: row.institution_logo_url,
    description: row.description,
    bankConnectionId: row.bank_connection_id,
    connectionStatus: (row.connection_status as PublicConnectionStatus | null) ?? null,
    archived: row.archived,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  }
}

export interface TransactionRow {
  id: string
  account_id: string
  booked_at: Date | string
  value_date: Date | string | null
  amount: string
  currency: string | null
  description: string | null
  counterparty: string | null
  counterparty_account: string | null
  category: string | null
  status: string | null
  source: string
  created_at: Date
  updated_at: Date
}

export function toPublicTransaction(row: TransactionRow): PublicTransaction {
  return {
    id: row.id,
    accountId: row.account_id,
    bookedAt: toDateString(row.booked_at),
    valueDate: row.value_date === null ? null : toDateString(row.value_date),
    amount: row.amount,
    currency: row.currency,
    description: row.description,
    counterparty: row.counterparty,
    counterpartyAccount: row.counterparty_account,
    category: row.category,
    status: row.status,
    source: row.source,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  }
}

export interface ImportRunRow {
  id: string
  account_id: string | null
  account_name: string | null
  file_name: string | null
  imported: number
  skipped: number
  failed: number
  created_at: Date
}

export function toPublicImportRun(row: ImportRunRow): PublicImportRun {
  return {
    id: row.id,
    accountId: row.account_id,
    accountName: row.account_name,
    fileName: row.file_name,
    imported: row.imported,
    skipped: row.skipped,
    failed: row.failed,
    createdAt: row.created_at.toISOString(),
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

export interface ProfileRow {
  first_name: string | null
  last_name: string | null
  locale: string | null
  country: string | null
  currency: string | null
  timezone: string | null
}

export function toPublicProfile(row: ProfileRow): PublicProfile {
  return {
    firstName: row.first_name,
    lastName: row.last_name,
    locale: row.locale,
    country: row.country,
    currency: row.currency,
    timezone: row.timezone,
  }
}

export interface ConsentRow {
  terms_accepted_at: Date | null
  privacy_accepted_at: Date | null
  product_updates_opt_in: boolean
}

export function toPublicConsent(row: ConsentRow): PublicConsent {
  return {
    termsAcceptedAt: row.terms_accepted_at === null ? null : row.terms_accepted_at.toISOString(),
    privacyAcceptedAt:
      row.privacy_accepted_at === null ? null : row.privacy_accepted_at.toISOString(),
    productUpdatesOptIn: row.product_updates_opt_in,
  }
}

export interface CloudPreferencesRow {
  sync_opt_in: boolean
  multi_device_sync: boolean
}

export function toPublicCloudPreferences(row: CloudPreferencesRow): PublicCloudPreferences {
  return {
    syncOptIn: row.sync_opt_in,
    multiDeviceSync: row.multi_device_sync,
  }
}

export interface BankInstitutionRow {
  id: string
  provider: string
  external_id: string
  name: string
  country: string | null
  logo_url: string | null
}

export function toPublicBankInstitution(row: BankInstitutionRow): PublicBankInstitution {
  return {
    id: row.id,
    provider: row.provider,
    externalId: row.external_id,
    name: row.name,
    country: row.country,
    logoUrl: row.logo_url,
  }
}

export interface BankConnectionRow {
  id: string
  provider: string
  institution_id: string | null
  institution_external_id: string | null
  institution_name: string | null
  institution_country: string | null
  institution_logo_url: string | null
  status: string
  last_synced_at: Date | null
  last_sync_status: string | null
  last_error: string | null
  consecutive_failures: number | null
  account_count: string | null
  created_at: Date
  updated_at: Date
}

export function toPublicBankConnection(row: BankConnectionRow): PublicBankConnection {
  const institution: PublicBankInstitution | null =
    row.institution_id !== null && row.institution_external_id !== null && row.institution_name !== null
      ? {
          id: row.institution_id,
          provider: row.provider,
          externalId: row.institution_external_id,
          name: row.institution_name,
          country: row.institution_country,
          logoUrl: row.institution_logo_url,
        }
      : null

  return {
    id: row.id,
    provider: row.provider,
    institution,
    status: row.status as PublicConnectionStatus,
    lastSyncedAt: row.last_synced_at === null ? null : row.last_synced_at.toISOString(),
    lastSyncStatus: (row.last_sync_status as PublicSyncStatus | null) ?? null,
    lastError: row.last_error,
    consecutiveFailures: row.consecutive_failures ?? 0,
    accountCount: Number(row.account_count ?? '0'),
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  }
}
