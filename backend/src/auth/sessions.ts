// Session lifecycle and device management.
//
// A session is an opaque random token. Only its keyed hash is stored. Sessions
// are resolved on each request and are deleted on logout, when a device is
// revoked, or when the user is deleted.
import type { Db } from '../common/db.js'
import { toPublicUser, type UserRow } from '../common/serialize.js'
import type { PublicUser } from '../types.js'
import { createSessionToken, hashSessionToken } from './crypto.js'

export const SESSION_COOKIE_NAME = 'paeonia_session'

export interface CreatedSession {
  token: string
  expiresAt: Date
}

export interface SessionContextInfo {
  userAgent: string | null
  ipAddress: string | null
}

export interface PublicSession {
  id: string
  userAgent: string | null
  ipAddress: string | null
  label: string | null
  createdAt: string
  lastSeenAt: string
  expiresAt: string
  current: boolean
}

interface SessionRow {
  id: string
  user_agent: string | null
  ip_address: string | null
  label: string | null
  created_at: Date
  last_seen_at: Date
  expires_at: Date
}

function toPublicSession(row: SessionRow, current: boolean): PublicSession {
  return {
    id: row.id,
    userAgent: row.user_agent,
    ipAddress: row.ip_address,
    label: row.label,
    createdAt: row.created_at.toISOString(),
    lastSeenAt: row.last_seen_at.toISOString(),
    expiresAt: row.expires_at.toISOString(),
    current,
  }
}

export async function createSession(
  pool: Db,
  options: { userId: string; ttlDays: number; authSecret: string } & Partial<SessionContextInfo>,
): Promise<CreatedSession> {
  const token = createSessionToken()
  const tokenHash = hashSessionToken(token, options.authSecret)
  const expiresAt = new Date(Date.now() + options.ttlDays * 24 * 60 * 60 * 1000)
  await pool.query(
    `INSERT INTO sessions (user_id, token_hash, expires_at, user_agent, ip_address)
     VALUES ($1, $2, $3, $4, $5)`,
    [options.userId, tokenHash, expiresAt, options.userAgent ?? null, options.ipAddress ?? null],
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
  if (!row) {
    return null
  }
  // Refresh the device "last seen" timestamp at most once per minute to keep
  // the write cost off the hot path.
  await pool.query(
    `UPDATE sessions SET last_seen_at = now()
      WHERE token_hash = $1 AND last_seen_at < now() - interval '1 minute'`,
    [tokenHash],
  )
  return toPublicUser(row)
}

export async function destroySession(
  pool: Db,
  authSecret: string,
  token: string,
): Promise<void> {
  const tokenHash = hashSessionToken(token, authSecret)
  await pool.query('DELETE FROM sessions WHERE token_hash = $1', [tokenHash])
}

export async function listSessions(
  pool: Db,
  userId: string,
  authSecret: string,
  currentToken: string | null,
): Promise<PublicSession[]> {
  const currentHash = currentToken ? hashSessionToken(currentToken, authSecret) : null
  const result = await pool.query<SessionRow & { token_hash: string }>(
    `SELECT id, user_agent, ip_address, label, created_at, last_seen_at, expires_at, token_hash
       FROM sessions
      WHERE user_id = $1 AND expires_at > now()
      ORDER BY last_seen_at DESC`,
    [userId],
  )
  return result.rows.map((row) => toPublicSession(row, row.token_hash === currentHash))
}

// Revokes a single session. The current session may also be revoked this way.
export async function revokeSession(pool: Db, userId: string, sessionId: string): Promise<boolean> {
  const result = await pool.query('DELETE FROM sessions WHERE id = $1 AND user_id = $2', [
    sessionId,
    userId,
  ])
  return (result.rowCount ?? 0) > 0
}

// Revokes every session except the one making the request.
export async function revokeOtherSessions(
  pool: Db,
  userId: string,
  authSecret: string,
  currentToken: string,
): Promise<number> {
  const currentHash = hashSessionToken(currentToken, authSecret)
  const result = await pool.query(
    'DELETE FROM sessions WHERE user_id = $1 AND token_hash <> $2',
    [userId, currentHash],
  )
  return result.rowCount ?? 0
}

// Revokes all sessions for a user (used after a password change or reset).
export async function revokeAllSessions(pool: Db, userId: string): Promise<number> {
  const result = await pool.query('DELETE FROM sessions WHERE user_id = $1', [userId])
  return result.rowCount ?? 0
}

export async function setSessionLabel(
  pool: Db,
  userId: string,
  sessionId: string,
  label: string | null,
): Promise<boolean> {
  const result = await pool.query(
    'UPDATE sessions SET label = $1 WHERE id = $2 AND user_id = $3',
    [label, sessionId, userId],
  )
  return (result.rowCount ?? 0) > 0
}
