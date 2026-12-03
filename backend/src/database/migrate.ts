// Migration runner.
//
// Applies pending migrations in order, each inside its own transaction, and
// records applied migrations in `schema_migrations`. Running it repeatedly is
// safe (idempotent).
import type { Db } from '../common/db.js'
import { migrations } from './migrations.js'

export async function runMigrations(pool: Db): Promise<number> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `)

  const applied = await pool.query<{ id: number }>('SELECT id FROM schema_migrations')
  const appliedIds = new Set(applied.rows.map((row) => row.id))

  let appliedCount = 0
  const pending = [...migrations].sort((a, b) => a.id - b.id)

  for (const migration of pending) {
    if (appliedIds.has(migration.id)) {
      continue
    }
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query(migration.sql)
      await client.query('INSERT INTO schema_migrations (id, name) VALUES ($1, $2)', [
        migration.id,
        migration.name,
      ])
      await client.query('COMMIT')
      appliedCount += 1
    } catch (error) {
      await client.query('ROLLBACK')
      throw error
    } finally {
      client.release()
    }
  }

  return appliedCount
}
