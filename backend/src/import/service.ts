// CSV import service.
//
// Parsed rows are inserted with a deterministic `import_hash` so that importing
// the same file twice does not create duplicate transactions. Every attempt is
// also recorded in `import_runs`, which is what the import history reports.
import { createHash } from 'node:crypto'
import { withTransaction, type Db } from '../common/db.js'
import { toPublicImportRun, type ImportRunRow } from '../common/serialize.js'
import type { PublicImportRun } from '../types.js'
import { assertAccountOwnership } from '../transactions/service.js'
import { parseTransactionCsv, type ImportParseError } from './csv.js'

export interface ImportResult {
  imported: number
  skipped: number
  failed: number
  errors: ImportParseError[]
}

export interface ListImportRunsResult {
  runs: PublicImportRun[]
  total: number
}

export async function importTransactions(
  pool: Db,
  userId: string,
  accountId: string,
  content: string,
  fileName: string | null = null,
): Promise<ImportResult> {
  await assertAccountOwnership(pool, userId, accountId)

  const parsed = parseTransactionCsv(content)
  let imported = 0
  let skipped = 0

  // The bookings and the run record are written together, so a recorded run
  // always matches the rows that were actually stored.
  await withTransaction(pool, async (client) => {
    for (const row of parsed.rows) {
      const importHash = computeImportHash(accountId, row)
      const result = await client.query<{ id: string }>(
        `INSERT INTO transactions
           (user_id, account_id, booked_at, amount, description, counterparty, category, import_hash, source)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'imported')
         ON CONFLICT (user_id, import_hash) DO NOTHING
         RETURNING id`,
        [
          userId,
          accountId,
          row.bookedAt,
          row.amount,
          row.description,
          row.counterparty,
          row.category,
          importHash,
        ],
      )
      if (result.rowCount && result.rowCount > 0) {
        imported += 1
      } else {
        skipped += 1
      }
    }

    await client.query(
      `INSERT INTO import_runs
         (user_id, account_id, account_name, file_name, imported, skipped, failed)
       VALUES ($1, $2, (SELECT name FROM accounts WHERE id = $2), $3, $4, $5, $6)`,
      [userId, accountId, fileName, imported, skipped, parsed.errors.length],
    )
  })

  return {
    imported,
    skipped,
    failed: parsed.errors.length,
    errors: parsed.errors,
  }
}

export async function listImportRuns(
  pool: Db,
  userId: string,
  options: { limit: number; offset: number },
): Promise<ListImportRunsResult> {
  const totalResult = await pool.query<{ count: string }>(
    'SELECT COUNT(*)::text AS count FROM import_runs WHERE user_id = $1',
    [userId],
  )
  const result = await pool.query<ImportRunRow>(
    `SELECT id, account_id, account_name, file_name, imported, skipped, failed, created_at
       FROM import_runs
      WHERE user_id = $1
      ORDER BY created_at DESC
      LIMIT $2 OFFSET $3`,
    [userId, options.limit, options.offset],
  )

  return {
    runs: result.rows.map(toPublicImportRun),
    total: Number(totalResult.rows[0]?.count ?? '0'),
  }
}

function computeImportHash(
  accountId: string,
  row: { bookedAt: string; amount: string; description: string | null; counterparty: string | null },
): string {
  const parts = [
    accountId,
    row.bookedAt,
    row.amount,
    row.description ?? '',
    row.counterparty ?? '',
  ]
  return createHash('sha256').update(parts.join('\u0000')).digest('hex')
}
