// Application configuration, loaded from environment variables.
//
// Secrets and environment-specific values MUST NOT be hardcoded. See the
// repository `.env.example` for the full list of supported variables.
export type NodeEnv = 'development' | 'production' | 'test'

export type SameSitePolicy = 'lax' | 'strict' | 'none'

export type MailTransportKind = 'log' | 'smtp' | 'http'

export interface SmtpMailConfig {
  host: string
  port: number
  secure: boolean
  user: string | null
  password: string | null
}

export interface HttpMailConfig {
  url: string
  token: string
}

export interface MailConfig {
  transport: MailTransportKind
  from: string
  smtp: SmtpMailConfig | null
  http: HttpMailConfig | null
}

export interface WebAuthnConfig {
  rpId: string
  rpName: string
  origin: string
}

export interface TokenTtlConfig {
  emailVerificationHours: number
  passwordResetMinutes: number
  emailOtpMinutes: number
  twoFactorChallengeMinutes: number
  oauthStateMinutes: number
}

export interface RateLimitConfig {
  windowSeconds: number
  maxAttempts: number
}

// Which open-banking provider implementation is active. The provider is
// interchangeable: `mock` runs entirely locally, `tink` talks to the Tink API.
export type OpenBankingProviderId = 'mock' | 'tink'

// The operating mode. `mock` uses the local provider, `sandbox` uses the
// provider's test environment and `production` uses live bank connections.
export type OpenBankingMode = 'mock' | 'sandbox' | 'production'

export interface TinkConfig {
  clientId: string
  clientSecret: string
  market: string
  locale: string
}

export interface OpenBankingConfig {
  provider: OpenBankingProviderId
  mode: OpenBankingMode
  // Absolute URL the provider redirects the user back to after authorization.
  // It always points at the backend callback route, never at the frontend.
  redirectUri: string
  tink: TinkConfig | null
}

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
  appBaseUrl: string
  apiBaseUrl: string
  bootstrapAdminEmails: string[]
  mail: MailConfig
  webauthn: WebAuthnConfig
  tokenTtl: TokenTtlConfig
  rateLimit: RateLimitConfig
  openBanking: OpenBankingConfig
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

function parseInteger(value: string, key: string, options: { min: number; max: number }): number {
  const parsed = Number(value)
  if (!Number.isInteger(parsed) || parsed < options.min || parsed > options.max) {
    throw new Error(`${key} must be an integer between ${options.min} and ${options.max}.`)
  }
  return parsed
}

function parseBoolean(value: string): boolean {
  return value.toLowerCase() === 'true' || value === '1'
}

function loadMailConfig(env: NodeJS.ProcessEnv, isProduction: boolean): MailConfig {
  const transportValue = (readEnv(env, 'MAIL_TRANSPORT') ?? 'log').toLowerCase()
  if (transportValue !== 'log' && transportValue !== 'smtp' && transportValue !== 'http') {
    throw new Error('MAIL_TRANSPORT must be one of "log", "smtp" or "http".')
  }
  const transport: MailTransportKind = transportValue
  const from = readEnv(env, 'MAIL_FROM') ?? 'PAEONIA <no-reply@paeonia.local>'

  let smtp: SmtpMailConfig | null = null
  if (transport === 'smtp') {
    const host = readEnv(env, 'SMTP_HOST')
    if (!host) {
      throw new Error('SMTP_HOST is required when MAIL_TRANSPORT=smtp.')
    }
    const port = parseInteger(readEnv(env, 'SMTP_PORT') ?? '587', 'SMTP_PORT', {
      min: 1,
      max: 65535,
    })
    const user = readEnv(env, 'SMTP_USER') ?? null
    const password = readEnv(env, 'SMTP_PASSWORD') ?? null
    if ((user === null) !== (password === null)) {
      throw new Error('SMTP_USER and SMTP_PASSWORD must be provided together.')
    }
    smtp = {
      host,
      port,
      secure: parseBoolean(readEnv(env, 'SMTP_SECURE') ?? (port === 465 ? 'true' : 'false')),
      user,
      password,
    }
  }

  let http: HttpMailConfig | null = null
  if (transport === 'http') {
    const url = readEnv(env, 'MAIL_HTTP_URL')
    if (!url) {
      throw new Error('MAIL_HTTP_URL is required when MAIL_TRANSPORT=http.')
    }
    const token = readEnv(env, 'MAIL_HTTP_TOKEN')
    if (!token) {
      throw new Error('MAIL_HTTP_TOKEN is required when MAIL_TRANSPORT=http.')
    }
    http = { url, token }
  }

  if (isProduction && transport === 'log') {
    throw new Error('MAIL_TRANSPORT=log is not allowed in production; configure smtp or http.')
  }

  return { transport, from, smtp, http }
}

function loadOpenBankingConfig(
  env: NodeJS.ProcessEnv,
  apiBaseUrl: string,
  isProduction: boolean,
): OpenBankingConfig {
  const providerValue = (readEnv(env, 'OPEN_BANKING_PROVIDER') ?? 'mock').toLowerCase()
  if (providerValue !== 'mock' && providerValue !== 'tink') {
    throw new Error('OPEN_BANKING_PROVIDER must be one of "mock" or "tink".')
  }
  const provider: OpenBankingProviderId = providerValue

  const defaultMode = provider === 'mock' ? 'mock' : 'sandbox'
  const modeValue = (readEnv(env, 'OPEN_BANKING_MODE') ?? defaultMode).toLowerCase()
  if (modeValue !== 'mock' && modeValue !== 'sandbox' && modeValue !== 'production') {
    throw new Error('OPEN_BANKING_MODE must be one of "mock", "sandbox" or "production".')
  }
  const mode: OpenBankingMode = modeValue
  if (provider === 'mock' && mode !== 'mock') {
    throw new Error('OPEN_BANKING_MODE must be "mock" when OPEN_BANKING_PROVIDER=mock.')
  }
  if (mode === 'production' && !isProduction) {
    throw new Error('OPEN_BANKING_MODE=production requires NODE_ENV=production.')
  }

  let tink: TinkConfig | null = null
  if (provider === 'tink') {
    const clientId = readEnv(env, 'TINK_CLIENT_ID')
    const clientSecret = readEnv(env, 'TINK_CLIENT_SECRET')
    if (!clientId || !clientSecret) {
      throw new Error(
        'TINK_CLIENT_ID and TINK_CLIENT_SECRET are required when OPEN_BANKING_PROVIDER=tink.',
      )
    }
    tink = {
      clientId,
      clientSecret,
      market: readEnv(env, 'TINK_MARKET') ?? 'DE',
      locale: readEnv(env, 'TINK_LOCALE') ?? 'de_DE',
    }
  }

  return {
    provider,
    mode,
    redirectUri: `${apiBaseUrl}/banking/callback`,
    tink,
  }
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

  const appBaseUrl = readEnv(env, 'APP_BASE_URL') ?? frontendOrigin
  // Public base URL of the API itself. Used to build the OAuth redirect URI
  // that providers call back to; it points at the backend, not the frontend.
  let apiBaseUrl = readEnv(env, 'API_ORIGIN') ?? 'http://localhost:3001'
  try {
    apiBaseUrl = new URL(apiBaseUrl).origin
  } catch {
    throw new Error('API_ORIGIN must be a valid absolute URL.')
  }
  const bootstrapAdminEmails = (readEnv(env, 'BOOTSTRAP_ADMIN_EMAILS') ?? '')
    .split(',')
    .map((value) => value.trim().toLowerCase())
    .filter((value) => value.length > 0)
  let webAuthnOrigin = readEnv(env, 'WEBAUTHN_ORIGIN') ?? frontendOrigin
  try {
    // Normalise the origin used for WebAuthn verification (no trailing slash).
    webAuthnOrigin = new URL(webAuthnOrigin).origin
  } catch {
    throw new Error('WEBAUTHN_ORIGIN must be a valid absolute URL.')
  }
  const rpId = readEnv(env, 'WEBAUTHN_RP_ID') ?? new URL(frontendOrigin).hostname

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
    appBaseUrl,
    apiBaseUrl,
    bootstrapAdminEmails,
    mail: loadMailConfig(env, isProduction),
    webauthn: {
      rpId,
      rpName: readEnv(env, 'WEBAUTHN_RP_NAME') ?? 'PAEONIA',
      origin: webAuthnOrigin,
    },
    tokenTtl: {
      emailVerificationHours: parseInteger(
        readEnv(env, 'EMAIL_VERIFICATION_TTL_HOURS') ?? '24',
        'EMAIL_VERIFICATION_TTL_HOURS',
        { min: 1, max: 720 },
      ),
      passwordResetMinutes: parseInteger(
        readEnv(env, 'PASSWORD_RESET_TTL_MINUTES') ?? '60',
        'PASSWORD_RESET_TTL_MINUTES',
        { min: 5, max: 1440 },
      ),
      emailOtpMinutes: parseInteger(
        readEnv(env, 'EMAIL_OTP_TTL_MINUTES') ?? '10',
        'EMAIL_OTP_TTL_MINUTES',
        { min: 1, max: 60 },
      ),
      twoFactorChallengeMinutes: parseInteger(
        readEnv(env, 'TWO_FACTOR_CHALLENGE_TTL_MINUTES') ?? '10',
        'TWO_FACTOR_CHALLENGE_TTL_MINUTES',
        { min: 1, max: 60 },
      ),
      oauthStateMinutes: parseInteger(
        readEnv(env, 'OAUTH_STATE_TTL_MINUTES') ?? '10',
        'OAUTH_STATE_TTL_MINUTES',
        { min: 1, max: 60 },
      ),
    },
    rateLimit: {
      windowSeconds: parseInteger(readEnv(env, 'AUTH_RATE_LIMIT_WINDOW_SECONDS') ?? '300', 'AUTH_RATE_LIMIT_WINDOW_SECONDS', {
        min: 10,
        max: 3600,
      }),
      maxAttempts: parseInteger(readEnv(env, 'AUTH_RATE_LIMIT_MAX_ATTEMPTS') ?? '10', 'AUTH_RATE_LIMIT_MAX_ATTEMPTS', {
        min: 1,
        max: 1000,
      }),
    },
    openBanking: loadOpenBankingConfig(env, apiBaseUrl, isProduction),
  }
}
