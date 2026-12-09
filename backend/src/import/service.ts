// CSV import service.
//
// Parsed rows are inserted with a deterministic `import_hash` so that importing
// the same file twice does not create duplicate transactions.
import { createHash } from 'node:crypto'
import { withTransaction, type Db } from '../common/db.js'
import { assertAccountOwnership } from '../transactions/service.js'
import { parseTransactionCsv, type ImportParseError } from './csv.js'

export interface ImportResult {
  imported: number
  skipped: number
  failed: number
  errors: ImportParseError[]
}

export async function importTransactions(
  pool: Db,
  userId: string,
  accountId: string,
  content: string,
): Promise<ImportResult> {
  await assertAccountOwnership(pool, userId, accountId)

  const parsed = parseTransactionCsv(content)
  let imported = 0
  let skipped = 0

  if (parsed.rows.length > 0) {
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
    })
  }

  return {
    imported,
    skipped,
    failed: parsed.errors.length,
    errors: parsed.errors,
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
