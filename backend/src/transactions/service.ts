// Transaction persistence and business logic.
//
// Every transaction belongs to a user and to one of that user's accounts.
import type { Db } from '../common/db.js'
import { NotFoundError } from '../common/errors.js'
import { toPublicTransaction, type TransactionRow } from '../common/serialize.js'
import type { PublicTransaction } from '../types.js'

export interface CreateTransactionInput {
  accountId: string
  bookedAt: string
  amount: string
  description: string | null
  counterparty: string | null
  category: string | null
}

export interface UpdateTransactionInput {
  bookedAt?: string
  amount?: string
  description?: string | null
  counterparty?: string | null
  category?: string | null
}

// The orderings a caller may ask for. Kept to a fixed set so the ORDER BY is
// never built from user input.
export type TransactionSort = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc'

const ORDER_BY: Record<TransactionSort, string> = {
  date_desc: 'booked_at DESC, created_at DESC',
  date_asc: 'booked_at ASC, created_at ASC',
  amount_desc: 'amount DESC, booked_at DESC',
  amount_asc: 'amount ASC, booked_at DESC',
}

export interface ListTransactionsFilter {
  accountId?: string
  from?: string
  to?: string
  // Free-text search over description, counterparty and category.
  search?: string
  sort: TransactionSort
  limit: number
  offset: number
}

export interface ListTransactionsResult {
  transactions: PublicTransaction[]
  total: number
}

const TRANSACTION_COLUMNS = `
  id, account_id, booked_at, value_date, amount, currency, description, counterparty,
  counterparty_account, category, status, source, created_at, updated_at
`

export async function listTransactions(
  pool: Db,
  userId: string,
  filter: ListTransactionsFilter,
): Promise<ListTransactionsResult> {
  const conditions = ['user_id = $1']
  const values: unknown[] = [userId]

  if (filter.accountId) {
    values.push(filter.accountId)
    conditions.push(`account_id = $${values.length}`)
  }
  if (filter.from) {
    values.push(filter.from)
    conditions.push(`booked_at >= $${values.length}`)
  }
  if (filter.to) {
    values.push(filter.to)
    conditions.push(`booked_at <= $${values.length}`)
  }
  if (filter.search) {
    // One placeholder reused across the three searchable columns.
    values.push(likePattern(filter.search))
    const position = values.length
    conditions.push(
      `(description ILIKE $${position} OR counterparty ILIKE $${position} OR category ILIKE $${position})`,
    )
  }

  const where = `WHERE ${conditions.join(' AND ')}`

  const totalResult = await pool.query<{ count: string }>(
    `SELECT COUNT(*)::text AS count FROM transactions ${where}`,
    values,
  )

  values.push(filter.limit, filter.offset)
  const result = await pool.query<TransactionRow>(
    `SELECT ${TRANSACTION_COLUMNS}
       FROM transactions
       ${where}
      ORDER BY ${ORDER_BY[filter.sort]}
      LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  )

  return {
    transactions: result.rows.map(toPublicTransaction),
    total: Number(totalResult.rows[0]?.count ?? '0'),
  }
}

export async function getTransaction(
  pool: Db,
  userId: string,
  transactionId: string,
): Promise<PublicTransaction | null> {
  const result = await pool.query<TransactionRow>(
    `SELECT ${TRANSACTION_COLUMNS} FROM transactions WHERE id = $1 AND user_id = $2`,
    [transactionId, userId],
  )
  const row = result.rows[0]
  return row ? toPublicTransaction(row) : null
}

export async function createTransaction(
  pool: Db,
  userId: string,
  input: CreateTransactionInput,
): Promise<PublicTransaction> {
  await assertAccountOwnership(pool, userId, input.accountId)
  const result = await pool.query<TransactionRow>(
    `INSERT INTO transactions
       (user_id, account_id, booked_at, amount, description, counterparty, category)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING ${TRANSACTION_COLUMNS}`,
    [
      userId,
      input.accountId,
      input.bookedAt,
      input.amount,
      input.description,
      input.counterparty,
      input.category,
    ],
  )
  const row = result.rows[0]
  if (!row) {
    throw new Error('Transaction insert returned no row.')
  }
  return toPublicTransaction(row)
}

export async function updateTransaction(
  pool: Db,
  userId: string,
  transactionId: string,
  input: UpdateTransactionInput,
): Promise<PublicTransaction> {
  const assignments: string[] = []
  const values: unknown[] = []
  let position = 1

  function add(column: string, value: unknown): void {
    assignments.push(`${column} = $${position}`)
    values.push(value)
    position += 1
  }

  if (input.bookedAt !== undefined) add('booked_at', input.bookedAt)
  if (input.amount !== undefined) add('amount', input.amount)
  if (input.description !== undefined) add('description', input.description)
  if (input.counterparty !== undefined) add('counterparty', input.counterparty)
  if (input.category !== undefined) add('category', input.category)

  if (assignments.length === 0) {
    const existing = await getTransaction(pool, userId, transactionId)
    if (!existing) {
      throw new NotFoundError('The transaction was not found.')
    }
    return existing
  }

  assignments.push('updated_at = now()')
  values.push(transactionId, userId)

  const result = await pool.query<TransactionRow>(
    `UPDATE transactions
        SET ${assignments.join(', ')}
      WHERE id = $${position} AND user_id = $${position + 1}
      RETURNING ${TRANSACTION_COLUMNS}`,
    values,
  )
  const row = result.rows[0]
  if (!row) {
    throw new NotFoundError('The transaction was not found.')
  }
  return toPublicTransaction(row)
}

export async function deleteTransaction(
  pool: Db,
  userId: string,
  transactionId: string,
): Promise<void> {
  const result = await pool.query('DELETE FROM transactions WHERE id = $1 AND user_id = $2', [
    transactionId,
    userId,
  ])
  if (result.rowCount === 0) {
    throw new NotFoundError('The transaction was not found.')
  }
}

export async function assertAccountOwnership(
  pool: Db,
  userId: string,
  accountId: string,
): Promise<void> {
  const result = await pool.query('SELECT 1 FROM accounts WHERE id = $1 AND user_id = $2', [
    accountId,
    userId,
  ])
  if (result.rowCount === 0) {
    throw new NotFoundError('The account was not found.')
  }
}

// Escapes the LIKE wildcards so a search for a literal "%" or "_" matches that
// character instead of acting as a pattern.
function likePattern(term: string): string {
  const escaped = term.replace(/[\\%_]/g, (match) => `\\${match}`)
  return `%${escaped}%`
}

export function isTransactionSort(value: string): value is TransactionSort {
  return value in ORDER_BY
}
