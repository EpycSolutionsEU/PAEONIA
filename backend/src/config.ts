// Application configuration, loaded from environment variables.
//
// Secrets and environment-specific values MUST NOT be hardcoded. See the
// repository `.env.example` for the full list of supported variables.
export type NodeEnv = 'development' | 'production' | 'test'

export type SameSitePolicy = 'lax' | 'strict' | 'none'

export interface Config {
  nodeEnv: NodeEnv
  isProduction: boolean
  host: string
  port: number
  databaseUrl: string
  redisUrl: string | null
  frontendOrigin: string
  corsOrigins: string[]
  cookieSameSite: SameSitePolicy
  authSecret: string
  sessionTtlDays: number
}

function readEnv(env: NodeJS.ProcessEnv, key: string): string | undefined {
  const value = env[key]
  return value === undefined || value.trim() === '' ? undefined : value.trim()
}

function parseSameSite(value: string): SameSitePolicy {
  const normalized = value.toLowerCase()
  if (normalized === 'lax' || normalized === 'strict' || normalized === 'none') {
    return normalized
  }
  throw new Error(`COOKIE_SAME_SITE must be Lax, Strict or None (received "${value}").`)
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const nodeEnv = (readEnv(env, 'NODE_ENV') ?? 'development') as NodeEnv
  const isProduction = nodeEnv === 'production'

  const databaseUrl = readEnv(env, 'DATABASE_URL')
  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required.')
  }

  const authSecret = readEnv(env, 'AUTH_SECRET')
  if (!authSecret) {
    throw new Error('AUTH_SECRET is required.')
  }
  if (authSecret.length < 32) {
    throw new Error('AUTH_SECRET must be at least 32 characters long.')
  }

  const frontendOrigin = readEnv(env, 'FRONTEND_ORIGIN') ?? 'http://localhost:1420'
  const corsOrigins = (readEnv(env, 'CORS_ORIGINS') ?? frontendOrigin)
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0)

  const cookieSameSite = parseSameSite(readEnv(env, 'COOKIE_SAME_SITE') ?? 'Lax')
  if (cookieSameSite === 'none' && !isProduction) {
    throw new Error('COOKIE_SAME_SITE=None is only allowed with NODE_ENV=production and HTTPS.')
  }

  const port = Number(readEnv(env, 'PORT') ?? '3001')
  if (!Number.isInteger(port) || port <= 0 || port > 65535) {
    throw new Error(`PORT must be a valid port number (received "${env.PORT}").`)
  }

  const sessionTtlDays = Number(readEnv(env, 'SESSION_TTL_DAYS') ?? '30')
  if (!Number.isInteger(sessionTtlDays) || sessionTtlDays <= 0) {
    throw new Error('SESSION_TTL_DAYS must be a positive integer.')
  }

  return {
    nodeEnv,
    isProduction,
    host: readEnv(env, 'HOST') ?? '0.0.0.0',
    port,
    databaseUrl,
    redisUrl: readEnv(env, 'REDIS_URL') ?? null,
    frontendOrigin,
    corsOrigins,
    cookieSameSite,
    authSecret,
    sessionTtlDays,
  }
}
