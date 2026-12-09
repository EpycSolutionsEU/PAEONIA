// Account persistence and business logic.
//
// Accounts belong to a user. The current balance is derived from the opening
// balance plus all transactions on the account; it is never stored directly.
import type { Db } from '../common/db.js'
import { NotFoundError } from '../common/errors.js'
import { toPublicAccount, type AccountRow } from '../common/serialize.js'
import { ACCOUNT_TYPES, type AccountType, type PublicAccount } from '../types.js'

export interface CreateAccountInput {
  name: string
  type: AccountType
  currency: string
  openingBalance: string
  // Optional master data a manually created account may carry. A manual
  // account is fully usable without a bank connection (see agents/DEVELOPMENT).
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

// The current balance is always derived from the opening balance plus the
// bookings, so it can never drift from the transactions. `connection_status`
// comes from the optional bank connection so the UI can show whether a
// connected account is still in sync.
const ACCOUNT_SELECT = `
  SELECT a.id, a.name, a.type, a.source, a.currency, a.opening_balance,
         (a.opening_balance + COALESCE(SUM(t.amount), 0))::numeric(14, 2) AS balance,
         a.available_balance, a.iban, a.owner_name, a.institution_name,
         a.institution_logo_url, a.description, a.bank_connection_id,
         bc.status AS connection_status,
         a.archived, a.created_at, a.updated_at
    FROM accounts a
    LEFT JOIN transactions t ON t.account_id = a.id
    LEFT JOIN bank_connections bc ON bc.id = a.bank_connection_id
`

export async function listAccounts(pool: Db, userId: string): Promise<PublicAccount[]> {
  const result = await pool.query<AccountRow>(
    `${ACCOUNT_SELECT}
       WHERE a.user_id = $1
       GROUP BY a.id, bc.status
       ORDER BY a.created_at ASC, a.name ASC`,
    [userId],
  )
  return result.rows.map(toPublicAccount)
}

export async function getAccount(
  pool: Db,
  userId: string,
  accountId: string,
): Promise<PublicAccount | null> {
  const result = await pool.query<AccountRow>(
    `${ACCOUNT_SELECT}
       WHERE a.user_id = $1 AND a.id = $2
       GROUP BY a.id, bc.status`,
    [userId, accountId],
  )
  const row = result.rows[0]
  return row ? toPublicAccount(row) : null
}

export async function requireAccount(
  pool: Db,
  userId: string,
  accountId: string,
): Promise<PublicAccount> {
  const account = await getAccount(pool, userId, accountId)
  if (!account) {
    throw new NotFoundError('The account was not found.')
  }
  return account
}

export async function createAccount(
  pool: Db,
  userId: string,
  input: CreateAccountInput,
): Promise<PublicAccount> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO accounts
       (user_id, name, type, currency, opening_balance, source,
        institution_name, iban, description)
     VALUES ($1, $2, $3, $4, $5, 'manual', $6, $7, $8)
     RETURNING id`,
    [
      userId,
      input.name,
      input.type,
      input.currency,
      input.openingBalance,
      input.institutionName ?? null,
      input.iban ?? null,
      input.description ?? null,
    ],
  )
  const inserted = result.rows[0]
  if (!inserted) {
    throw new Error('Account insert returned no row.')
  }
  return requireAccount(pool, userId, inserted.id)
}

export async function updateAccount(
  pool: Db,
  userId: string,
  accountId: string,
  input: UpdateAccountInput,
): Promise<PublicAccount> {
  const assignments: string[] = []
  const values: unknown[] = []
  let position = 1

  function add(column: string, value: unknown): void {
    assignments.push(`${column} = $${position}`)
    values.push(value)
    position += 1
  }

  if (input.name !== undefined) add('name', input.name)
  if (input.type !== undefined) add('type', input.type)
  if (input.currency !== undefined) add('currency', input.currency)
  if (input.openingBalance !== undefined) add('opening_balance', input.openingBalance)
  if (input.institutionName !== undefined) add('institution_name', input.institutionName)
  if (input.iban !== undefined) add('iban', input.iban)
  if (input.description !== undefined) add('description', input.description)
  if (input.archived !== undefined) add('archived', input.archived)

  if (assignments.length === 0) {
    return requireAccount(pool, userId, accountId)
  }

  assignments.push('updated_at = now()')
  values.push(accountId, userId)

  const result = await pool.query<{ id: string }>(
    `UPDATE accounts
        SET ${assignments.join(', ')}
      WHERE id = $${position} AND user_id = $${position + 1}
      RETURNING id`,
    values,
  )
  if (result.rowCount === 0) {
    throw new NotFoundError('The account was not found.')
  }
  return requireAccount(pool, userId, accountId)
}

export async function deleteAccount(
  pool: Db,
  userId: string,
  accountId: string,
): Promise<void> {
  const result = await pool.query(
    'DELETE FROM accounts WHERE id = $1 AND user_id = $2',
    [accountId, userId],
  )
  if (result.rowCount === 0) {
    throw new NotFoundError('The account was not found.')
  }
}

export function isAccountType(value: string): value is AccountType {
  return (ACCOUNT_TYPES as readonly string[]).includes(value)
}
