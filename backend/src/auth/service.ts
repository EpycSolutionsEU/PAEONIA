// Authentication service: registration, credential verification and account
// security mutations that are not tied to a single sub-process.
import type { Db } from '../common/db.js'
import { withTransaction } from '../common/db.js'
import { randomBytes } from 'node:crypto'
import { ConflictError } from '../common/errors.js'
import { toPublicUser, type UserRow } from '../common/serialize.js'
import type { PublicUser } from '../types.js'
import { hashPassword, verifyPassword } from './crypto.js'

export interface RegisterInput {
  email: string
  password: string
  displayName: string | null
  // The guided registration collects everything before the account exists, so
  // the account, its master data, the consent record and the cloud preference
  // are written together in a single transaction. The account therefore only
  // comes into being once the visitor has reached the end of the wizard.
  firstName?: string | null
  lastName?: string | null
  locale?: string | null
  country?: string | null
  currency?: string | null
  timezone?: string | null
  cloudPreferences?: { syncOptIn: boolean; multiDeviceSync: boolean }
  consent?: { termsAccepted: boolean; privacyAccepted: boolean; productUpdatesOptIn: boolean }
}

export interface AuthUserRecord {
  id: string
  email: string
  displayName: string | null
  emailVerified: boolean
  passwordHash: string
}

export async function registerUser(pool: Db, input: RegisterInput): Promise<PublicUser> {
  const passwordHash = await hashPassword(input.password)
  try {
    return await withTransaction(pool, async (client) => {
      // The account is born at the end of the guided registration, so it is
      // marked as completed the moment it exists.
      const result = await client.query<UserRow>(
        `INSERT INTO users (email, password_hash, display_name, registration_completed_at)
         VALUES ($1, $2, $3, now())
         RETURNING id, email, display_name, email_verified, created_at`,
        [input.email, passwordHash, input.displayName],
      )
      const row = result.rows[0]
      if (!row) {
        throw new Error('User insert returned no row.')
      }

      await client.query(
        `INSERT INTO user_profiles (user_id, first_name, last_name, locale, country, currency, timezone)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          row.id,
          input.firstName ?? null,
          input.lastName ?? null,
          input.locale ?? null,
          input.country ?? null,
          input.currency ?? null,
          input.timezone ?? null,
        ],
      )

      if (input.consent) {
        await client.query(
          `INSERT INTO user_consents (user_id, terms_accepted_at, privacy_accepted_at, product_updates_opt_in)
           VALUES ($1,
                   CASE WHEN $2 THEN now() ELSE NULL END,
                   CASE WHEN $3 THEN now() ELSE NULL END,
                   $4)`,
          [
            row.id,
            input.consent.termsAccepted,
            input.consent.privacyAccepted,
            input.consent.productUpdatesOptIn,
          ],
        )
      }

      if (input.cloudPreferences) {
        await client.query(
          `INSERT INTO user_cloud_preferences (user_id, sync_opt_in, multi_device_sync)
           VALUES ($1, $2, $3)`,
          [row.id, input.cloudPreferences.syncOptIn, input.cloudPreferences.multiDeviceSync],
        )
      }

      return toPublicUser(row)
    })
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError('An account with this email already exists.')
    }
    throw error
  }
}

export async function findUserByEmail(pool: Db, email: string): Promise<AuthUserRecord | null> {
  const result = await pool.query<UserRow & { password_hash: string }>(
    `SELECT id, email, display_name, email_verified, created_at, password_hash
       FROM users
      WHERE email = $1`,
    [email],
  )
  const row = result.rows[0]
  if (!row) {
    return null
  }
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    emailVerified: row.email_verified,
    passwordHash: row.password_hash,
  }
}

// Creates an account for a federated login. The account starts without a usable
// password; the user signs in through the provider or sets a password later via
// the password reset flow.
export async function createFederatedUser(
  pool: Db,
  input: { email: string; displayName: string | null; emailVerified: boolean },
): Promise<PublicUser> {
  const passwordHash = await hashPassword(randomBytes(48).toString('base64url'))
  try {
    const result = await pool.query<UserRow>(
      `INSERT INTO users (email, password_hash, display_name, email_verified, email_verified_at, has_password)
       VALUES ($1, $2, $3, $4, CASE WHEN $4 THEN now() ELSE NULL END, FALSE)
       RETURNING id, email, display_name, email_verified, created_at`,
      [input.email, passwordHash, input.displayName, input.emailVerified],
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

export async function findPublicUserById(pool: Db, id: string): Promise<PublicUser | null> {
  const result = await pool.query<UserRow>(
    `SELECT id, email, display_name, email_verified, created_at FROM users WHERE id = $1`,
    [id],
  )
  const row = result.rows[0]
  return row ? toPublicUser(row) : null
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

// Verifies the current password before changing it. Returns false when the
// current password is wrong so the route can answer with a generic error.
export async function changePassword(
  pool: Db,
  input: { userId: string; currentPassword: string; newPassword: string },
): Promise<boolean> {
  const result = await pool.query<{ password_hash: string }>(
    'SELECT password_hash FROM users WHERE id = $1',
    [input.userId],
  )
  const row = result.rows[0]
  if (!row) {
    return false
  }
  if (!(await verifyPassword(input.currentPassword, row.password_hash))) {
    return false
  }
  const passwordHash = await hashPassword(input.newPassword)
  await pool.query(
    'UPDATE users SET password_hash = $1, password_changed_at = now(), has_password = TRUE, updated_at = now() WHERE id = $2',
    [passwordHash, input.userId],
  )
  return true
}

// Verifies a user's password without changing it. Used to re-authenticate
// before sensitive account-security changes.
export async function verifyUserPassword(
  pool: Db,
  userId: string,
  password: string,
): Promise<boolean> {
  const result = await pool.query<{ password_hash: string }>(
    'SELECT password_hash FROM users WHERE id = $1',
    [userId],
  )
  const row = result.rows[0]
  return row ? verifyPassword(password, row.password_hash) : false
}

// Replaces the password without checking the current one (password reset flow).
export async function replacePassword(
  pool: Db,
  input: { userId: string; newPassword: string },
): Promise<void> {
  const passwordHash = await hashPassword(input.newPassword)
  await pool.query(
    'UPDATE users SET password_hash = $1, password_changed_at = now(), has_password = TRUE, updated_at = now() WHERE id = $2',
    [passwordHash, input.userId],
  )
}

export async function markEmailVerified(pool: Db, userId: string): Promise<void> {
  await pool.query(
    'UPDATE users SET email_verified = TRUE, email_verified_at = now(), updated_at = now() WHERE id = $1',
    [userId],
  )
}

// Changes the email address. The new address starts unverified.
export async function changeEmail(
  pool: Db,
  input: { userId: string; email: string },
): Promise<PublicUser> {
  try {
    const result = await pool.query<UserRow>(
      `UPDATE users
          SET email = $1, email_verified = FALSE, email_verified_at = NULL, updated_at = now()
        WHERE id = $2
        RETURNING id, email, display_name, email_verified, created_at`,
      [input.email, input.userId],
    )
    const row = result.rows[0]
    if (!row) {
      throw new Error('User update returned no row.')
    }
    return toPublicUser(row)
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError('An account with this email already exists.')
    }
    throw error
  }
}

export interface AuthEventInput {
  userId: string | null
  type: string
  ipAddress: string | null
  userAgent: string | null
  metadata?: Record<string, unknown>
}

// Records an authentication event for auditing. Never stores secrets.
export async function recordAuthEvent(pool: Db, event: AuthEventInput): Promise<void> {
  await pool.query(
    `INSERT INTO auth_events (user_id, type, ip_address, user_agent, metadata)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      event.userId,
      event.type,
      event.ipAddress,
      event.userAgent,
      event.metadata === undefined ? null : JSON.stringify(event.metadata),
    ],
  )
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === '23505'
  )
}
