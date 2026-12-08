// Registration profile, consent and cloud preferences (steps 02, 04 and 05).
//
// The account identity (email, password, display name) lives on `users`; the
// personal master data, the consent record and the cloud preferences each live
// in their own table. Nothing in this module claims that a cloud service exists:
// `CLOUD_SYNC_AVAILABLE` is the single source of truth for that and is `false`
// until synchronisation is actually implemented.
import type { Db } from '../common/db.js'
import { withTransaction } from '../common/db.js'
import { ValidationError } from '../common/errors.js'
import {
  toPublicCloudPreferences,
  toPublicConsent,
  toPublicProfile,
  toPublicUser,
  type CloudPreferencesRow,
  type ConsentRow,
  type ProfileRow,
  type UserRow,
} from '../common/serialize.js'
import type {
  PublicCloudPreferences,
  PublicConsent,
  PublicProfile,
  PublicUser,
} from '../types.js'

// PAEONIA does not offer cloud synchronisation yet. The preference is stored so
// the account is ready for it, but the feature itself MUST NOT be presented as
// available until this flag flips.
export const CLOUD_SYNC_AVAILABLE = false

const EMPTY_PROFILE: PublicProfile = {
  firstName: null,
  lastName: null,
  locale: null,
  country: null,
  currency: null,
  timezone: null,
}

const EMPTY_CONSENT: PublicConsent = {
  termsAcceptedAt: null,
  privacyAcceptedAt: null,
  productUpdatesOptIn: false,
}

const EMPTY_CLOUD_PREFERENCES: PublicCloudPreferences = {
  syncOptIn: false,
  multiDeviceSync: false,
}

export async function getProfile(pool: Db, userId: string): Promise<PublicProfile> {
  const result = await pool.query<ProfileRow>(
    `SELECT first_name, last_name, locale, country, currency, timezone
       FROM user_profiles
      WHERE user_id = $1`,
    [userId],
  )
  const row = result.rows[0]
  return row ? toPublicProfile(row) : EMPTY_PROFILE
}

export interface ProfileUpdate {
  // The display name is optional: when it is omitted the account alias stays
  // untouched. The remaining fields are a complete replacement because every
  // caller submits the full profile.
  displayName?: string | null
  firstName?: string | null
  lastName?: string | null
  locale?: string | null
  country?: string | null
  currency?: string | null
  timezone?: string | null
}

export async function updateProfile(
  pool: Db,
  userId: string,
  input: ProfileUpdate,
): Promise<{ user: PublicUser; profile: PublicProfile }> {
  return withTransaction(pool, async (client) => {
    const updated = await client.query<UserRow>(
      `UPDATE users
          SET display_name = CASE WHEN $2 THEN $3 ELSE display_name END,
              updated_at = now()
        WHERE id = $1
        RETURNING id, email, display_name, email_verified, created_at`,
      [userId, input.displayName !== undefined, input.displayName ?? null],
    )
    const userRow = updated.rows[0]
    if (!userRow) {
      throw new Error('User update returned no row.')
    }

    const profileResult = await client.query<ProfileRow>(
      `INSERT INTO user_profiles (user_id, first_name, last_name, locale, country, currency, timezone)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (user_id) DO UPDATE
         SET first_name = EXCLUDED.first_name,
             last_name = EXCLUDED.last_name,
             locale = EXCLUDED.locale,
             country = EXCLUDED.country,
             currency = EXCLUDED.currency,
             timezone = EXCLUDED.timezone,
             updated_at = now()
       RETURNING first_name, last_name, locale, country, currency, timezone`,
      [
        userId,
        input.firstName ?? null,
        input.lastName ?? null,
        input.locale ?? null,
        input.country ?? null,
        input.currency ?? null,
        input.timezone ?? null,
      ],
    )
    const profileRow = profileResult.rows[0]
    return {
      user: toPublicUser(userRow),
      profile: profileRow ? toPublicProfile(profileRow) : EMPTY_PROFILE,
    }
  })
}

export async function getConsent(pool: Db, userId: string): Promise<PublicConsent> {
  const result = await pool.query<ConsentRow>(
    `SELECT terms_accepted_at, privacy_accepted_at, product_updates_opt_in
       FROM user_consents
      WHERE user_id = $1`,
    [userId],
  )
  const row = result.rows[0]
  return row ? toPublicConsent(row) : EMPTY_CONSENT
}

export interface ConsentInput {
  termsAccepted: boolean
  privacyAccepted: boolean
  productUpdatesOptIn: boolean
}

// Records consent. Re-accepting an already accepted consent keeps the original
// timestamp so the record remains a truthful history of the first agreement.
export async function recordConsent(
  pool: Db,
  userId: string,
  input: ConsentInput,
): Promise<PublicConsent> {
  const result = await pool.query<ConsentRow>(
    `INSERT INTO user_consents (user_id, terms_accepted_at, privacy_accepted_at, product_updates_opt_in)
     VALUES ($1,
             CASE WHEN $2 THEN now() ELSE NULL END,
             CASE WHEN $3 THEN now() ELSE NULL END,
             $4)
     ON CONFLICT (user_id) DO UPDATE
       SET terms_accepted_at = CASE
             WHEN $2 THEN COALESCE(user_consents.terms_accepted_at, now())
             ELSE user_consents.terms_accepted_at END,
           privacy_accepted_at = CASE
             WHEN $3 THEN COALESCE(user_consents.privacy_accepted_at, now())
             ELSE user_consents.privacy_accepted_at END,
           product_updates_opt_in = $4,
           updated_at = now()
     RETURNING terms_accepted_at, privacy_accepted_at, product_updates_opt_in`,
    [userId, input.termsAccepted, input.privacyAccepted, input.productUpdatesOptIn],
  )
  const row = result.rows[0]
  return row ? toPublicConsent(row) : EMPTY_CONSENT
}

export async function getCloudPreferences(
  pool: Db,
  userId: string,
): Promise<PublicCloudPreferences> {
  const result = await pool.query<CloudPreferencesRow>(
    `SELECT sync_opt_in, multi_device_sync
       FROM user_cloud_preferences
      WHERE user_id = $1`,
    [userId],
  )
  const row = result.rows[0]
  return row ? toPublicCloudPreferences(row) : EMPTY_CLOUD_PREFERENCES
}

export async function updateCloudPreferences(
  pool: Db,
  userId: string,
  input: PublicCloudPreferences,
): Promise<PublicCloudPreferences> {
  const result = await pool.query<CloudPreferencesRow>(
    `INSERT INTO user_cloud_preferences (user_id, sync_opt_in, multi_device_sync)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id) DO UPDATE
       SET sync_opt_in = $2,
           multi_device_sync = $3,
           updated_at = now()
     RETURNING sync_opt_in, multi_device_sync`,
    [userId, input.syncOptIn, input.multiDeviceSync],
  )
  const row = result.rows[0]
  return row ? toPublicCloudPreferences(row) : EMPTY_CLOUD_PREFERENCES
}

export async function isRegistrationComplete(pool: Db, userId: string): Promise<boolean> {
  const result = await pool.query<{ completed: boolean }>(
    `SELECT (registration_completed_at IS NOT NULL) AS completed FROM users WHERE id = $1`,
    [userId],
  )
  return result.rows[0]?.completed ?? false
}

// Marks the guided registration as finished. Idempotent: the first completion
// time is kept.
export async function markRegistrationComplete(pool: Db, userId: string): Promise<void> {
  await pool.query(
    `UPDATE users
        SET registration_completed_at = COALESCE(registration_completed_at, now()),
            updated_at = now()
      WHERE id = $1`,
    [userId],
  )
}

// Normalises an optional ISO 3166-1 alpha-2 country code. Shared by the
// registration and profile routes so the stored value is always canonical.
export function normaliseCountry(value: string | null | undefined): string | null | undefined {
  if (value === undefined || value === null) {
    return value
  }
  const upper = value.toUpperCase()
  if (!/^[A-Z]{2}$/.test(upper)) {
    throw new ValidationError('"country" must be a two-letter ISO 3166-1 alpha-2 code.')
  }
  return upper
}

// Normalises an optional ISO 4217 currency code.
export function normaliseCurrency(value: string | null | undefined): string | null | undefined {
  if (value === undefined || value === null) {
    return value
  }
  const upper = value.toUpperCase()
  if (!/^[A-Z]{3}$/.test(upper)) {
    throw new ValidationError('"currency" must be a three-letter ISO 4217 code.')
  }
  return upper
}

// Normalises an optional IANA time zone.
export function normaliseTimezone(value: string | null | undefined): string | null | undefined {
  if (value === undefined || value === null) {
    return value
  }
  try {
    // Throws for an unknown IANA zone, which makes this an authoritative check.
    new Intl.DateTimeFormat('en-US', { timeZone: value })
  } catch {
    throw new ValidationError('"timezone" must be a valid IANA time zone.')
  }
  return value
}
