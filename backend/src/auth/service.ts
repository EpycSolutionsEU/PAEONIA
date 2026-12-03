// Authentication service: user registration and credential verification.
import type { Db } from '../common/db.js'
import { ConflictError } from '../common/errors.js'
import { toPublicUser, type UserRow } from '../common/serialize.js'
import type { PublicUser } from '../types.js'
import { hashPassword, verifyPassword } from './crypto.js'

export interface RegisterInput {
  email: string
  password: string
  displayName: string | null
}

export async function registerUser(pool: Db, input: RegisterInput): Promise<PublicUser> {
  const passwordHash = await hashPassword(input.password)
  try {
    const result = await pool.query<UserRow>(
      `INSERT INTO users (email, password_hash, display_name)
       VALUES ($1, $2, $3)
       RETURNING id, email, display_name, email_verified, created_at`,
      [input.email, passwordHash, input.displayName],
    )
    const row = result.rows[0]
    if (!row) {
      throw new Error('User insert returned no row.')
    }
    return toPublicUser(row)
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError('An account with this email already exists.')
    }
    throw error
  }
}

export async function authenticateUser(
  pool: Db,
  input: { email: string; password: string },
): Promise<PublicUser | null> {
  const result = await pool.query<UserRow & { password_hash: string }>(
    `SELECT id, email, display_name, email_verified, created_at, password_hash
       FROM users
      WHERE email = $1`,
    [input.email],
  )
  const row = result.rows[0]
  if (!row) {
    return null
  }
  const valid = await verifyPassword(input.password, row.password_hash)
  return valid ? toPublicUser(row) : null
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === '23505'
  )
}
