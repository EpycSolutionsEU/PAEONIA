// Process entry point.
//
// Loads configuration, opens the PostgreSQL pool and the optional Redis
// connection, builds the Fastify application and listens for requests.
// Database migrations are NOT run implicitly; use `pnpm db:migrate`.
import { loadConfig } from './config.js'
import { createPool } from './common/db.js'
import { createRedis } from './common/redis.js'
import { buildApp } from './app.js'

const config = loadConfig()
const db = createPool(config.databaseUrl)
const redis = createRedis(config.redisUrl)

const app = await buildApp({ config, db, redis })

async function shutdown(signal: string): Promise<void> {
  app.log.info(`Received ${signal}, shutting down.`)
  try {
    await app.close()
    await db.end()
    if (redis) {
      redis.disconnect()
    }
  } finally {
    process.exit(0)
  }
}

process.on('SIGINT', () => void shutdown('SIGINT'))
process.on('SIGTERM', () => void shutdown('SIGTERM'))

try {
  await app.listen({ host: config.host, port: config.port })
} catch (error) {
  app.log.error({ err: error }, 'Failed to start the server')
  await db.end()
  process.exit(1)
}
