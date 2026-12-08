// In-memory rate limiter for sensitive authentication endpoints.
//
// A sliding window of attempt timestamps is kept per key (usually
// `route:client-ip`). The store is process-local: behind multiple backend
// instances the effective limit is multiplied by the instance count, which is
// acceptable for brute-force throttling and avoids a mandatory Redis dependency.
export interface RateLimitResult {
  allowed: boolean
  remaining: number
  retryAfterSeconds: number
}

export interface RateLimiter {
  consume(key: string): RateLimitResult
  reset(key: string): void
}

export interface RateLimiterOptions {
  windowSeconds: number
  maxAttempts: number
  now?: () => number
}

export function createRateLimiter(options: RateLimiterOptions): RateLimiter {
  const windowMs = options.windowSeconds * 1000
  const now = options.now ?? Date.now
  const hits = new Map<string, number[]>()

  // Drops timestamps that fell out of the window; removes empty entries.
  function prune(key: string, currentTime: number): number[] {
    const existing = hits.get(key)
    if (!existing) {
      return []
    }
    const recent = existing.filter((timestamp) => currentTime - timestamp < windowMs)
    if (recent.length === 0) {
      hits.delete(key)
    } else {
      hits.set(key, recent)
    }
    return recent
  }

  return {
    consume(key: string): RateLimitResult {
      const currentTime = now()
      const recent = prune(key, currentTime)
      if (recent.length >= options.maxAttempts) {
        const oldest = recent[0] ?? currentTime
        const retryAfterMs = windowMs - (currentTime - oldest)
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
        }
      }
      recent.push(currentTime)
      hits.set(key, recent)
      return {
        allowed: true,
        remaining: Math.max(0, options.maxAttempts - recent.length),
        retryAfterSeconds: 0,
      }
    },
    reset(key: string): void {
      hits.delete(key)
    },
  }
}
