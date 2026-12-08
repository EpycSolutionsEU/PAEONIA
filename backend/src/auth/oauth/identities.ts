// Linking local accounts to federated identities.
//
// A user may hold several identities (one per provider). On a federated
// sign-in the identity is looked up first; if it is unknown but the provider
// vouches for a verified email address that already belongs to a local account,
// the identity is linked automatically. Unlinking is blocked when it would
// remove the last remaining sign-in method.
import type { Db } from '../../common/db.js'
import { ConflictError, NotFoundError, UnauthorizedError, ValidationError } from '../../common/errors.js'
import type { PublicUser } from '../../types.js'
import { ensureFounderAccess } from '../permissions.js'
import { createFederatedUser, findPublicUserById, findUserByEmail } from '../service.js'
import type { OAuthProfile } from './flow.js'
import type { ProviderRow } from './providers.js'

export interface PublicIdentity {
  id: string
  providerId: string
  providerSlug: string
  providerName: string
  kind: string
  email: string | null
  createdAt: string
  lastLoginAt: string | null
}

interface IdentityRow {
  id: string
  provider_id: string
  provider_slug: string
  provider_name: string
  kind: string
  email: string | null
  created_at: Date
  last_login_at: Date | null
}

const IDENTITY_COLUMNS = `i.id, i.provider_id, p.slug AS provider_slug,
  p.display_name AS provider_name, p.kind, i.email, i.created_at, i.last_login_at`

function toPublicIdentity(row: IdentityRow): PublicIdentity {
  return {
    id: row.id,
    providerId: row.provider_id,
    providerSlug: row.provider_slug,
    providerName: row.provider_name,
    kind: row.kind,
    email: row.email,
    createdAt: row.created_at.toISOString(),
    lastLoginAt: row.last_login_at ? row.last_login_at.toISOString() : null,
  }
}

export async function listIdentities(pool: Db, userId: string): Promise<PublicIdentity[]> {
  const result = await pool.query<IdentityRow>(
    `SELECT ${IDENTITY_COLUMNS}
       FROM user_identities i
       JOIN auth_providers p ON p.id = i.provider_id
      WHERE i.user_id = $1
      ORDER BY i.created_at`,
    [userId],
  )
  return result.rows.map(toPublicIdentity)
}

async function findIdentityBySubject(
  pool: Db,
  providerId: string,
  subject: string,
): Promise<{ id: string; user_id: string } | null> {
  const result = await pool.query<{ id: string; user_id: string }>(
    'SELECT id, user_id FROM user_identities WHERE provider_id = $1 AND subject = $2',
    [providerId, subject],
  )
  return result.rows[0] ?? null
}

async function linkIdentity(
  pool: Db,
  input: { userId: string; providerId: string; subject: string; email: string | null },
): Promise<void> {
  const result = await pool.query(
    `INSERT INTO user_identities (user_id, provider_id, subject, email)
     VALUES ($1, $2, $3, $4)
     ON CONFLICT (provider_id, subject) DO NOTHING`,
    [input.userId, input.providerId, input.subject, input.email],
  )
  if ((result.rowCount ?? 0) === 0) {
    const existing = await findIdentityBySubject(pool, input.providerId, input.subject)
    if (existing && existing.user_id !== input.userId) {
      throw new ConflictError('This account is already linked to a different PAEONIA account.')
    }
  }
}

async function touchIdentity(pool: Db, identityId: string): Promise<void> {
  await pool.query('UPDATE user_identities SET last_login_at = now() WHERE id = $1', [identityId])
}

// Removes a link. The last remaining sign-in method cannot be removed: an
// account without a password and without identities would become unreachable.
export async function unlinkIdentity(
  pool: Db,
  userId: string,
  identityId: string,
): Promise<boolean> {
  const identity = await pool.query<{ id: string }>(
    'SELECT id FROM user_identities WHERE id = $1 AND user_id = $2',
    [identityId, userId],
  )
  if (identity.rows.length === 0) {
    throw new NotFoundError('The linked account was not found.')
  }
  const counts = await pool.query<{ identities: string; has_password: boolean }>(
    `SELECT (SELECT count(*)::text FROM user_identities WHERE user_id = $1) AS identities,
            (SELECT has_password FROM users WHERE id = $1) AS has_password`,
    [userId],
  )
  const remainingIdentities = Number(counts.rows[0]?.identities ?? '0')
  const hasPassword = counts.rows[0]?.has_password ?? false
  if (remainingIdentities <= 1 && !hasPassword) {
    throw new ValidationError(
      'You must set a password before removing your only linked account.',
    )
  }
  const result = await pool.query('DELETE FROM user_identities WHERE id = $1 AND user_id = $2', [
    identityId,
    userId,
  ])
  return (result.rowCount ?? 0) > 0
}

// Links a federated profile to an already-authenticated user (explicit account
// linking from the account settings). Like automatic linking, it requires the
// provider to vouch for a verified email address.
export async function linkProfileToUser(
  pool: Db,
  options: { userId: string; provider: ProviderRow; profile: OAuthProfile },
): Promise<void> {
  if (!options.profile.email || !options.profile.emailVerified) {
    throw new ValidationError(
      'The provider did not confirm a verified email address, so the account cannot be linked.',
    )
  }
  await linkIdentity(pool, {
    userId: options.userId,
    providerId: options.provider.id,
    subject: options.profile.subject,
    email: options.profile.email,
  })
}

export interface ResolvedOAuthUser {
  user: PublicUser
  created: boolean
}

// Resolves (or creates) the local account behind a verified federated profile.
export async function resolveOAuthUser(
  pool: Db,
  options: {
    provider: ProviderRow
    profile: OAuthProfile
    bootstrapAdminEmails: readonly string[]
  },
): Promise<ResolvedOAuthUser> {
  const { provider, profile } = options
  const existingLink = await findIdentityBySubject(pool, provider.id, profile.subject)
  if (existingLink) {
    await touchIdentity(pool, existingLink.id)
    const user = await findPublicUserById(pool, existingLink.user_id)
    if (!user) {
      throw new UnauthorizedError()
    }
    return { user, created: false }
  }

  if (!profile.email || !profile.emailVerified) {
    throw new ValidationError(
      'The provider did not confirm a verified email address, so the account cannot be linked.',
    )
  }

  const existingUser = await findUserByEmail(pool, profile.email)
  if (existingUser) {
    await linkIdentity(pool, {
      userId: existingUser.id,
      providerId: provider.id,
      subject: profile.subject,
      email: profile.email,
    })
    const user = await findPublicUserById(pool, existingUser.id)
    if (!user) {
      throw new UnauthorizedError()
    }
    return { user, created: false }
  }

  const created = await createFederatedUser(pool, {
    email: profile.email,
    displayName: profile.displayName,
    emailVerified: true,
  })
  await linkIdentity(pool, {
    userId: created.id,
    providerId: provider.id,
    subject: profile.subject,
    email: profile.email,
  })
  await ensureFounderAccess(pool, {
    userId: created.id,
    email: created.email,
    bootstrapAdminEmails: options.bootstrapAdminEmails,
  })
  return { user: created, created: true }
}
