// Two-factor authentication: TOTP, email OTP and backup codes.
//
// The TOTP seed is encrypted at rest with `AUTH_SECRET`. Backup codes are stored
// only as keyed hashes. Whether a user must complete a second factor is derived
// from `getTwoFactorStatus`.
import type { Db } from '../common/db.js'
import { createNumericCode, decryptSecret, encryptSecret, hashToken, randomBackupCode } from './crypto.js'
import { buildOtpauthUri, generateTotpSecret, verifyTotp } from './totp.js'

export type SecondFactorMethod = 'totp' | 'email'

const BACKUP_CODE_COUNT = 10

export interface TwoFactorStatus {
  totpEnabled: boolean
  emailOtpEnabled: boolean
  preferredMethod: SecondFactorMethod | null
  backupCodesRemaining: number
  passkeys: number
}

interface SettingsRow {
  totp_secret: string | null
  totp_enabled_at: Date | null
  email_otp_enabled: boolean
  preferred_method: string | null
}

async function readSettings(pool: Db, userId: string): Promise<SettingsRow | null> {
  const result = await pool.query<SettingsRow>(
    `SELECT totp_secret, totp_enabled_at, email_otp_enabled, preferred_method
       FROM two_factor_settings WHERE user_id = $1`,
    [userId],
  )
  return result.rows[0] ?? null
}

export async function getTwoFactorStatus(pool: Db, userId: string): Promise<TwoFactorStatus> {
  const [settings, counts] = await Promise.all([
    readSettings(pool, userId),
    pool.query<{ backup_codes: string; passkeys: string }>(
      `SELECT
         (SELECT count(*) FROM two_factor_backup_codes WHERE user_id = $1 AND used_at IS NULL) AS backup_codes,
         (SELECT count(*) FROM webauthn_credentials WHERE user_id = $1) AS passkeys`,
      [userId],
    ),
  ])
  const row = counts.rows[0]
  const preferred = settings?.preferred_method
  return {
    totpEnabled: settings?.totp_enabled_at != null,
    emailOtpEnabled: settings?.email_otp_enabled ?? false,
    preferredMethod: preferred === 'totp' || preferred === 'email' ? preferred : null,
    backupCodesRemaining: Number(row?.backup_codes ?? 0),
    passkeys: Number(row?.passkeys ?? 0),
  }
}

// A second factor is required at login once at least one method is active.
export async function requiresSecondFactor(pool: Db, userId: string): Promise<boolean> {
  const status = await getTwoFactorStatus(pool, userId)
  return status.totpEnabled || status.emailOtpEnabled || status.passkeys > 0
}

// Stores a new, not-yet-active TOTP seed and returns the material the client
// needs to display a QR code.
export async function beginTotpSetup(
  pool: Db,
  options: { userId: string; authSecret: string; accountName: string; issuer: string },
): Promise<{ secret: string; otpauthUri: string }> {
  const secret = generateTotpSecret()
  const encrypted = encryptSecret(secret, options.authSecret)
  await pool.query(
    `INSERT INTO two_factor_settings (user_id, totp_secret, totp_enabled_at)
     VALUES ($1, $2, NULL)
     ON CONFLICT (user_id) DO UPDATE SET totp_secret = EXCLUDED.totp_secret,
       totp_enabled_at = NULL, updated_at = now()`,
    [options.userId, encrypted],
  )
  return {
    secret,
    otpauthUri: buildOtpauthUri({
      secret,
      accountName: options.accountName,
      issuer: options.issuer,
    }),
  }
}

// Verifies the first code and activates TOTP. Returns the freshly generated
// backup codes on success.
export async function activateTotp(
  pool: Db,
  options: { userId: string; authSecret: string; code: string },
): Promise<{ ok: boolean; backupCodes: string[] }> {
  const settings = await readSettings(pool, options.userId)
  if (!settings?.totp_secret) {
    return { ok: false, backupCodes: [] }
  }
  const secret = decryptSecret(settings.totp_secret, options.authSecret)
  if (secret === null || !verifyTotp(secret, options.code)) {
    return { ok: false, backupCodes: [] }
  }
  await pool.query(
    'UPDATE two_factor_settings SET totp_enabled_at = now(), updated_at = now() WHERE user_id = $1',
    [options.userId],
  )
  const backupCodes = await regenerateBackupCodes(pool, options.userId, options.authSecret)
  return { ok: true, backupCodes }
}

export async function verifyTotpForUser(
  pool: Db,
  options: { userId: string; authSecret: string; code: string },
): Promise<boolean> {
  const settings = await readSettings(pool, options.userId)
  if (!settings?.totp_secret || settings.totp_enabled_at === null) {
    return false
  }
  const secret = decryptSecret(settings.totp_secret, options.authSecret)
  return secret !== null && verifyTotp(secret, options.code)
}

// Replaces all backup codes with a fresh set. Returns the plaintext codes once;
// only their hashes are persisted.
export async function regenerateBackupCodes(
  pool: Db,
  userId: string,
  authSecret: string,
): Promise<string[]> {
  const codes = Array.from({ length: BACKUP_CODE_COUNT }, () => randomBackupCode())
  await pool.query('DELETE FROM two_factor_backup_codes WHERE user_id = $1', [userId])
  const values = codes.map((code) => hashToken(code, authSecret))
  await pool.query(
    `INSERT INTO two_factor_backup_codes (user_id, code_hash)
     SELECT $1, unnest($2::text[])`,
    [userId, values],
  )
  return codes
}

// Consumes a backup code. Comparison is done on hashes so the plaintext code is
// never stored.
export async function consumeBackupCode(
  pool: Db,
  options: { userId: string; authSecret: string; code: string },
): Promise<boolean> {
  const normalized = options.code.trim().toUpperCase().replace(/\s/g, '')
  const hash = hashToken(normalized, options.authSecret)
  const result = await pool.query(
    `UPDATE two_factor_backup_codes SET used_at = now()
      WHERE user_id = $1 AND code_hash = $2 AND used_at IS NULL`,
    [options.userId, hash],
  )
  return (result.rowCount ?? 0) > 0
}

export async function setEmailOtpEnabled(pool: Db, userId: string, enabled: boolean): Promise<void> {
  await pool.query(
    `INSERT INTO two_factor_settings (user_id, email_otp_enabled)
     VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET email_otp_enabled = EXCLUDED.email_otp_enabled,
       updated_at = now()`,
    [userId, enabled],
  )
}

export async function setPreferredMethod(
  pool: Db,
  userId: string,
  method: SecondFactorMethod | null,
): Promise<void> {
  await pool.query(
    `INSERT INTO two_factor_settings (user_id, preferred_method)
     VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET preferred_method = EXCLUDED.preferred_method,
       updated_at = now()`,
    [userId, method],
  )
}

// Removes TOTP (and its backup codes) for a user.
export async function disableTotp(pool: Db, userId: string): Promise<void> {
  await pool.query(
    `UPDATE two_factor_settings
        SET totp_secret = NULL, totp_enabled_at = NULL, preferred_method = NULL, updated_at = now()
      WHERE user_id = $1`,
    [userId],
  )
  await pool.query('DELETE FROM two_factor_backup_codes WHERE user_id = $1', [userId])
}

// Generates a fresh numeric email OTP code (six digits).
export function createEmailOtpCode(): string {
  return createNumericCode(6)
}
