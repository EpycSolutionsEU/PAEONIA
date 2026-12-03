// Command-line entry point for `pnpm db:migrate`.
import { loadConfig } from '../config.js'
import { createPool } from '../common/db.js'
import { runMigrations } from './migrate.js'

const config = loadConfig()
const pool = createPool(config.databaseUrl)

try {
  const applied = await runMigrations(pool)
  if (applied === 0) {
    console.log('Database schema is up to date.')
  } else {
    console.log(`Applied ${applied} migration(s).`)
  }
} catch (error) {
  console.error('Migration failed:', error)
  process.exitCode = 1
} finally {
  await pool.end()
}
