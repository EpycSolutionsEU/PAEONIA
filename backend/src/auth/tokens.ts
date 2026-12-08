// Single-use authentication tokens.
//
// Used for email verification, password reset, email change requests, the email
// one-time password and the two-factor login challenge. Only a keyed hash of a
// token is stored; tokens are single-use (consumed) and time-bounded.
import type { Db } from '../common/db.js'
import { createSessionToken, hashToken } from './crypto.js'

export type AuthTokenType =
  | 'email_verification'
  | 'password_reset'
  | 'email_change'
  | 'two_factor_email'
  | 'two_factor_challenge'

export interface AuthTokenRow {
  id: string
  user_id: string
  type: AuthTokenType
  token_hash: string
  target: string | null
  attempts: number
  expires_at: Date
  consumed_at: Date | null
  created_at: Date
}

export interface CreatedAuthToken {
  id: string
  token: string
  expiresAt: Date
}

// Creates a token. When `token` is omitted a fresh 256-bit token is generated;
// callers that need a formatted code (email OTP) pass their own value.
export async function createAuthToken(
  pool: Db,
  options: {
    userId: string
    type: AuthTokenType
    ttlMs: number
    secret: string
    token?: string
    target?: string | null
  },
): Promise<CreatedAuthToken> {
  const token = options.token ?? createSessionToken()
  const tokenHash = hashToken(token, options.secret)
  const expiresAt = new Date(Date.now() + options.ttlMs)
  const result = await pool.query<{ id: string }>(
    `INSERT INTO auth_tokens (user_id, type, token_hash, target, expires_at)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id`,
    [options.userId, options.type, tokenHash, options.target ?? null, expiresAt],
  )
  const row = result.rows[0]
  if (!row) {
    throw new Error('Auth token insert returned no row.')
  }
  return { id: row.id, token, expiresAt }
}

// Creates a short numeric code token. Such codes have low entropy, so the
// stored hash is scoped with the user id (`userId:code`) to avoid a global
// hash collision when two users hold the same digit sequence at once.
export async function createUserCodeToken(
  pool: Db,
  options: {
    userId: string
    type: AuthTokenType
    code: string
    ttlMs: number
    secret: string
  },
): Promise<CreatedAuthToken> {
  const tokenHash = hashToken(`${options.userId}:${options.code}`, options.secret)
  const expiresAt = new Date(Date.now() + options.ttlMs)
  const result = await pool.query<{ id: string }>(
    `INSERT INTO auth_tokens (user_id, type, token_hash, expires_at)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [options.userId, options.type, tokenHash, expiresAt],
  )
  const row = result.rows[0]
  if (!row) {
    throw new Error('Auth token insert returned no row.')
  }
  return { id: row.id, token: options.code, expiresAt }
}

// Looks up a user-scoped code token that is valid (matching type and user, not
// consumed, not expired).
export async function findUserCodeToken(
  pool: Db,
  options: { userId: string; type: AuthTokenType; code: string; secret: string },
): Promise<AuthTokenRow | null> {
  const tokenHash = hashToken(`${options.userId}:${options.code}`, options.secret)
  const result = await pool.query<AuthTokenRow>(
    `SELECT id, user_id, type, token_hash, target, attempts, expires_at, consumed_at, created_at
       FROM auth_tokens
      WHERE token_hash = $1 AND user_id = $2 AND type = $3
        AND consumed_at IS NULL AND expires_at > now()`,
    [tokenHash, options.userId, options.type],
  )
  return result.rows[0] ?? null
}

// Looks up a token that is valid (matching type, not consumed, not expired).
export async function findAuthToken(
  pool: Db,
  options: { token: string; type: AuthTokenType; secret: string },
): Promise<AuthTokenRow | null> {
  const tokenHash = hashToken(options.token, options.secret)
  const result = await pool.query<AuthTokenRow>(
    `SELECT id, user_id, type, token_hash, target, attempts, expires_at, consumed_at, created_at
       FROM auth_tokens
      WHERE token_hash = $1 AND type = $2 AND consumed_at IS NULL AND expires_at > now()`,
    [tokenHash, options.type],
  )
  return result.rows[0] ?? null
}

// Marks a token as consumed. Returns false when it was already consumed, which
// makes the operation safe against concurrent use.
export async function consumeAuthTokenById(pool: Db, id: string): Promise<boolean> {
  const result = await pool.query(
    'UPDATE auth_tokens SET consumed_at = now() WHERE id = $1 AND consumed_at IS NULL',
    [id],
  )
  return (result.rowCount ?? 0) > 0
}

export async function incrementAuthTokenAttempts(pool: Db, id: string): Promise<number> {
  const result = await pool.query<{ attempts: number }>(
    'UPDATE auth_tokens SET attempts = attempts + 1 WHERE id = $1 RETURNING attempts',
    [id],
  )
  return result.rows[0]?.attempts ?? 0
}

// Removes the outstanding tokens of a given type for a user (for example after
// a successful password reset or when re-issuing a verification email).
export async function deleteAuthTokens(
  pool: Db,
  userId: string,
  type: AuthTokenType,
): Promise<void> {
  await pool.query('DELETE FROM auth_tokens WHERE user_id = $1 AND type = $2 AND consumed_at IS NULL', [
    userId,
    type,
  ])
}
