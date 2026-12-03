// Session lifecycle.
//
// A session is an opaque random token. Only its keyed hash is stored. Sessions
// are resolved on each request and are deleted on logout or user deletion.
import type { Db } from '../common/db.js'
import { toPublicUser, type UserRow } from '../common/serialize.js'
import type { PublicUser } from '../types.js'
import { createSessionToken, hashSessionToken } from './crypto.js'

export const SESSION_COOKIE_NAME = 'paeonia_session'

export interface CreatedSession {
  token: string
  expiresAt: Date
}

export async function createSession(
  pool: Db,
  options: { userId: string; ttlDays: number; authSecret: string },
): Promise<CreatedSession> {
  const token = createSessionToken()
  const tokenHash = hashSessionToken(token, options.authSecret)
  const expiresAt = new Date(Date.now() + options.ttlDays * 24 * 60 * 60 * 1000)
  await pool.query(
    'INSERT INTO sessions (user_id, token_hash, expires_at) VALUES ($1, $2, $3)',
    [options.userId, tokenHash, expiresAt],
  )
  return { token, expiresAt }
}

export async function resolveSessionUser(
  pool: Db,
  authSecret: string,
  token: string,
): Promise<PublicUser | null> {
  const tokenHash = hashSessionToken(token, authSecret)
  const result = await pool.query<UserRow>(
    `SELECT u.id, u.email, u.display_name, u.email_verified, u.created_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = $1 AND s.expires_at > now()`,
    [tokenHash],
  )
  const row = result.rows[0]
  return row ? toPublicUser(row) : null
}

export async function destroySession(
  pool: Db,
  authSecret: string,
  token: string,
): Promise<void> {
  const tokenHash = hashSessionToken(token, authSecret)
  await pool.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash])
}
