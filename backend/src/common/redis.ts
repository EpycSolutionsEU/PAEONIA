// Redis connection used for caching and realtime delivery.
//
// Redis is optional for the first milestone: when `REDIS_URL` is not set the
// backend runs without it and reports its absence in `/health` and `/status`.
import { Redis } from 'ioredis'

export function createRedis(redisUrl: string | null): Redis | null {
  if (!redisUrl) {
    return null
  }
  return new Redis(redisUrl, {
    lazyConnect: true,
    maxRetriesPerRequest: 2,
    enableOfflineQueue: false,
  })
}

export async function isRedisReachable(redis: Redis | null): Promise<boolean> {
  if (!redis) {
    return false
  }
  try {
    if (redis.status === 'wait') {
      await redis.connect()
    }
    const result = await redis.ping()
    return result === 'PONG'
  } catch {
    return false
  }
}
