// Health and readiness endpoints.
//
// `/health` is a liveness probe: it never touches external services and always
// answers while the process is running. `/status` is a readiness probe: it
// checks the database and, when configured, Redis.
import type { FastifyInstance } from 'fastify'
import type { AppContext } from '../types.js'
import { sendOk } from '../common/http.js'
import { isRedisReachable } from '../common/redis.js'

const startedAt = Date.now()

export function registerHealthRoutes(app: FastifyInstance, context: AppContext): void {
  app.get('/health', async (_request, reply) => {
    return sendOk(reply, {
      status: 'ok',
      uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
      timestamp: new Date().toISOString(),
    })
  })

  app.get('/status', async (_request, reply) => {
    const database = await isDatabaseReachable(context)
    const redis = context.redis ? (await isRedisReachable(context.redis) ? 'up' : 'down') : 'disabled'
    const ready = database === 'up'

    return reply
      .status(ready ? 200 : 503)
      .header('Cache-Control', 'no-store')
      .send({
        success: true,
        data: {
          status: ready ? 'ok' : 'degraded',
          database,
          redis,
          timestamp: new Date().toISOString(),
        },
      })
  })
}

async function isDatabaseReachable(context: AppContext): Promise<'up' | 'down'> {
  try {
    await context.db.query('SELECT 1')
    return 'up'
  } catch {
    return 'down'
  }
}
