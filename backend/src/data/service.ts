// Data management service.
//
// Three operations over the user's own financial records: an inventory of what
// is stored, a full export of it as CSV, and the single destructive action that
// clears it. Nothing is derived from anywhere but the user's rows, and the
// export is written in a shape the importer reads back, so a download can be
// re-imported without transformation.
import { withTransaction, type Db } from '../common/db.js'
import type {
  PublicDataDeletion,
  PublicDataExport,
  PublicDataOverview,
} from '../types.js'

interface OverviewRow {
  accounts: string
  active_accounts: string
  transactions: string
  first_booked: string | null
  last_booked: string | null
  imports: string
}

export async function getDataOverview(pool: Db, userId: string): Promise<PublicDataOverview> {
  const result = await pool.query<OverviewRow>(
    `SELECT (SELECT COUNT(*) FROM accounts WHERE user_id = $1)::text AS accounts,
            (SELECT COUNT(*) FROM accounts WHERE user_id = $1 AND archived = FALSE)::text AS active_accounts,
            (SELECT COUNT(*) FROM transactions WHERE user_id = $1)::text AS transactions,
            (SELECT MIN(booked_at)::text FROM transactions WHERE user_id = $1) AS first_booked,
            (SELECT MAX(booked_at)::text FROM transactions WHERE user_id = $1) AS last_booked,
            (SELECT COUNT(*) FROM import_runs WHERE user_id = $1)::text AS imports`,
    [userId],
  )

  const row = result.rows[0]
  const totalAccounts = Number(row?.accounts ?? '0')
  const activeAccounts = Number(row?.active_accounts ?? '0')

  return {
    accounts: { total: totalAccounts, active: activeAccounts, archived: totalAccounts - activeAccounts },
    transactions: {
      total: Number(row?.transactions ?? '0'),
      firstBookedAt: row?.first_booked ?? null,
      lastBookedAt: row?.last_booked ?? null,
    },
    imports: { total: Number(row?.imports ?? '0') },
  }
}

// One exported booking, joined with the name and currency of its account so a
// row stays readable on its own.
export interface ExportRow {
  bookedAt: string
  amount: string
  description: string | null
  counterparty: string | null
  category: string | null
  currency: string | null
  accountName: string
  source: string
}

export async function exportData(
  pool: Db,
  userId: string,
  today: Date = new Date(),
): Promise<PublicDataExport> {
  const result = await pool.query<ExportRow>(
    `SELECT t.booked_at AS "bookedAt",
            t.amount,
            t.description,
            t.counterparty,
            t.category,
            COALESCE(t.currency, a.currency) AS currency,
            a.name AS "accountName",
            t.source
       FROM transactions t
       JOIN accounts a ON a.id = t.account_id
      WHERE t.user_id = $1
      ORDER BY t.booked_at ASC, t.created_at ASC`,
    [userId],
  )

  return {
    fileName: `paeonia-transactions-${today.toISOString().slice(0, 10)}.csv`,
    content: buildTransactionsCsv(result.rows),
    rows: result.rows.length,
  }
}

// The exported column order. `date`, `amount`, `description`, `counterparty`
// and `category` are the names the importer recognises; the remaining columns
// are extra context that the importer ignores on a re-import.
const EXPORT_COLUMNS = [
  'date',
  'amount',
  'description',
  'counterparty',
  'category',
  'account',
  'currency',
  'source',
] as const

export function buildTransactionsCsv(rows: readonly ExportRow[]): string {
  const lines = [EXPORT_COLUMNS.join(',')]
  for (const row of rows) {
    lines.push(
      [
        row.bookedAt,
        row.amount,
        row.description,
        row.counterparty,
        row.category,
        row.accountName,
        row.currency,
        row.source,
      ]
        .map(csvField)
        .join(','),
    )
  }
  return `${lines.join('\r\n')}\r\n`
}

// Quotes a field when it contains a separator, a quote or a line break and
// doubles embedded quotes, per RFC 4180.
function csvField(value: string | null): string {
  const text = value ?? ''
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

export async function deleteAllData(pool: Db, userId: string): Promise<PublicDataDeletion> {
  return withTransaction(pool, async (client) => {
    const transactions = await client.query('DELETE FROM transactions WHERE user_id = $1', [userId])
    const imports = await client.query('DELETE FROM import_runs WHERE user_id = $1', [userId])
    const accounts = await client.query('DELETE FROM accounts WHERE user_id = $1', [userId])
    return {
      accounts: accounts.rowCount ?? 0,
      transactions: transactions.rowCount ?? 0,
      imports: imports.rowCount ?? 0,
    }
  })
}
