// PostgreSQL connection pool and transaction helper.
//
// The backend is the only component that talks to the database (see ADR 0003).
import pg from 'pg'

const { Pool } = pg

export type Db = pg.Pool
export type DbClient = pg.PoolClient

export function createPool(databaseUrl: string): Db {
  return new Pool({
    connectionString: databaseUrl,
    max: 10,
    idleTimeoutMillis: 30_000,
  })
}

// Runs `fn` inside a database transaction. On error the transaction is rolled
// back and the error is re-thrown.
export async function withTransaction<T>(
  pool: Db,
  fn: (client: DbClient) => Promise<T>,
): Promise<T> {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const result = await fn(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
