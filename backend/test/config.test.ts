// Unit tests for configuration loading.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { loadConfig } from '../src/config.js'

const baseEnv = {
  DATABASE_URL: 'postgres://user:pass@localhost:5432/paeonia',
  AUTH_SECRET: 'a'.repeat(32),
}

test('loadConfig applies documented defaults', () => {
  const config = loadConfig({ ...baseEnv })
  assert.equal(config.nodeEnv, 'development')
  assert.equal(config.port, 3001)
  assert.equal(config.host, '0.0.0.0')
  assert.equal(config.cookieSameSite, 'lax')
  assert.equal(config.sessionTtlDays, 30)
  assert.equal(config.redisUrl, null)
})

test('loadConfig requires DATABASE_URL', () => {
  assert.throws(() => loadConfig({ AUTH_SECRET: 'a'.repeat(32) }), /DATABASE_URL is required/)
})

test('loadConfig requires a sufficiently long AUTH_SECRET', () => {
  assert.throws(
    () => loadConfig({ DATABASE_URL: baseEnv.DATABASE_URL, AUTH_SECRET: 'short' }),
    /at least 32 characters/,
  )
})

test('loadConfig rejects COOKIE_SAME_SITE=None outside production', () => {
  assert.throws(
    () => loadConfig({ ...baseEnv, COOKIE_SAME_SITE: 'None' }),
    /only allowed with NODE_ENV=production/,
  )
})

test('loadConfig allows COOKIE_SAME_SITE=None in production', () => {
  const config = loadConfig({
    ...baseEnv,
    NODE_ENV: 'production',
    COOKIE_SAME_SITE: 'None',
    MAIL_TRANSPORT: 'smtp',
    SMTP_HOST: 'smtp.example.com',
  })
  assert.equal(config.cookieSameSite, 'none')
  assert.equal(config.isProduction, true)
  assert.equal(config.mail.transport, 'smtp')
})

test('loadConfig rejects the log mail transport in production', () => {
  assert.throws(
    () => loadConfig({ ...baseEnv, NODE_ENV: 'production' }),
    /MAIL_TRANSPORT=log is not allowed in production/,
  )
})

test('loadConfig requires SMTP credentials and host together', () => {
  assert.throws(
    () => loadConfig({ ...baseEnv, MAIL_TRANSPORT: 'smtp' }),
    /SMTP_HOST is required/,
  )
  assert.throws(
    () => loadConfig({ ...baseEnv, MAIL_TRANSPORT: 'smtp', SMTP_HOST: 'smtp.example.com', SMTP_USER: 'u' }),
    /SMTP_USER and SMTP_PASSWORD must be provided together/,
  )
})

test('loadConfig applies authentication token and rate-limit defaults', () => {
  const config = loadConfig({ ...baseEnv })
  assert.equal(config.mail.transport, 'log')
  assert.equal(config.tokenTtl.emailVerificationHours, 24)
  assert.equal(config.tokenTtl.passwordResetMinutes, 60)
  assert.equal(config.tokenTtl.emailOtpMinutes, 10)
  assert.equal(config.tokenTtl.twoFactorChallengeMinutes, 10)
  assert.equal(config.rateLimit.maxAttempts, 10)
  assert.equal(config.webauthn.rpName, 'PAEONIA')
})

test('loadConfig parses CORS origins and validates the port', () => {
  const config = loadConfig({ ...baseEnv, CORS_ORIGINS: 'http://a.test, http://b.test' })
  assert.deepEqual(config.corsOrigins, ['http://a.test', 'http://b.test'])
  assert.throws(() => loadConfig({ ...baseEnv, PORT: 'nope' }), /PORT must be a valid port/)
})
