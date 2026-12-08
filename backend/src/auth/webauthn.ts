// Passkey (WebAuthn) registration and authentication.
//
// Signature verification, attestation handling and counter replay checks are
// delegated to `@simplewebauthn/server`. This module wires that library to the
// database: it persists credentials and keeps short-lived challenges in
// `webauthn_challenges`, returning only an opaque challenge id to the client.
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from '@simplewebauthn/server'
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from '@simplewebauthn/server'
import type { Db } from '../common/db.js'

const CHALLENGE_TTL_MS = 5 * 60 * 1000

interface CredentialRow {
  id: string
  credential_id: string
  public_key: Buffer
  counter: string
  transports: string | null
  device_type: string | null
  backed_up: boolean
  name: string | null
  created_at: Date
  last_used_at: Date | null
}

export interface PasskeySummary {
  id: string
  name: string | null
  deviceType: string | null
  backedUp: boolean
  createdAt: string
  lastUsedAt: string | null
}

function toTransports(value: string | null): string[] | undefined {
  if (!value) {
    return undefined
  }
  const list = value.split(',').filter((entry) => entry.length > 0)
  return list.length > 0 ? list : undefined
}

function toPasskeySummary(row: CredentialRow): PasskeySummary {
  return {
    id: row.id,
    name: row.name,
    deviceType: row.device_type,
    backedUp: row.backed_up,
    createdAt: row.created_at.toISOString(),
    lastUsedAt: row.last_used_at ? row.last_used_at.toISOString() : null,
  }
}

export async function listPasskeys(pool: Db, userId: string): Promise<PasskeySummary[]> {
  const result = await pool.query<CredentialRow>(
    `SELECT id, credential_id, public_key, counter, transports, device_type, backed_up, name,
            created_at, last_used_at
       FROM webauthn_credentials
      WHERE user_id = $1
      ORDER BY created_at ASC`,
    [userId],
  )
  return result.rows.map(toPasskeySummary)
}

async function storeChallenge(
  pool: Db,
  options: { userId: string | null; challenge: string; type: 'registration' | 'authentication' },
): Promise<string> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO webauthn_challenges (user_id, challenge, type, expires_at)
     VALUES ($1, $2, $3, $4)
     RETURNING id`,
    [options.userId, options.challenge, options.type, new Date(Date.now() + CHALLENGE_TTL_MS)],
  )
  const row = result.rows[0]
  if (!row) {
    throw new Error('WebAuthn challenge insert returned no row.')
  }
  return row.id
}

async function takeChallenge(
  pool: Db,
  challengeId: string,
  type: 'registration' | 'authentication',
): Promise<{ challenge: string; userId: string | null } | null> {
  const result = await pool.query<{ challenge: string; user_id: string | null }>(
    `DELETE FROM webauthn_challenges
      WHERE id = $1 AND type = $2 AND expires_at > now()
      RETURNING challenge, user_id`,
    [challengeId, type],
  )
  const row = result.rows[0]
  return row ? { challenge: row.challenge, userId: row.user_id } : null
}

export async function purgeExpiredChallenges(pool: Db): Promise<void> {
  await pool.query('DELETE FROM webauthn_challenges WHERE expires_at <= now()')
}

export async function createRegistrationOptions(
  pool: Db,
  options: {
    userId: string
    rpId: string
    rpName: string
    userName: string
    userDisplayName: string | null
  },
): Promise<{ challengeId: string; options: Awaited<ReturnType<typeof generateRegistrationOptions>> }> {
  const existing = await pool.query<{ credential_id: string; transports: string | null }>(
    'SELECT credential_id, transports FROM webauthn_credentials WHERE user_id = $1',
    [options.userId],
  )
  const registrationOptions = await generateRegistrationOptions({
    rpName: options.rpName,
    rpID: options.rpId,
    userID: new TextEncoder().encode(options.userId),
    userName: options.userName,
    userDisplayName: options.userDisplayName ?? options.userName,
    attestationType: 'none',
    excludeCredentials: existing.rows.map((row) => ({
      id: row.credential_id,
      transports: toTransports(row.transports),
    })),
    authenticatorSelection: { residentKey: 'preferred', userVerification: 'preferred' },
  })
  const challengeId = await storeChallenge(pool, {
    userId: options.userId,
    challenge: registrationOptions.challenge,
    type: 'registration',
  })
  return { challengeId, options: registrationOptions }
}

export async function verifyRegistration(
  pool: Db,
  options: {
    challengeId: string
    response: RegistrationResponseJSON
    expectedOrigin: string
    expectedRPID: string
    name: string | null
  },
): Promise<{ ok: boolean; credentialId?: string }> {
  const challenge = await takeChallenge(pool, options.challengeId, 'registration')
  if (!challenge || challenge.userId === null) {
    return { ok: false }
  }
  let verification: Awaited<ReturnType<typeof verifyRegistrationResponse>>
  try {
    verification = await verifyRegistrationResponse({
      response: options.response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: options.expectedOrigin,
      expectedRPID: options.expectedRPID,
      requireUserVerification: false,
    })
  } catch {
    return { ok: false }
  }
  if (!verification.verified) {
    return { ok: false }
  }
  const { credential, credentialDeviceType, credentialBackedUp } = verification.registrationInfo
  await pool.query(
    `INSERT INTO webauthn_credentials
       (user_id, credential_id, public_key, counter, transports, device_type, backed_up, name)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     ON CONFLICT (credential_id) DO NOTHING`,
    [
      challenge.userId,
      credential.id,
      Buffer.from(credential.publicKey),
      credential.counter,
      credential.transports?.join(',') ?? null,
      credentialDeviceType,
      credentialBackedUp,
      options.name,
    ],
  )
  return { ok: true, credentialId: credential.id }
}

export async function createAuthenticationOptions(
  pool: Db,
  options: {
    rpId: string
    userId: string | null
  },
): Promise<{ challengeId: string; options: Awaited<ReturnType<typeof generateAuthenticationOptions>> }> {
  let allowCredentials: { id: string; transports?: string[] }[] | undefined
  if (options.userId !== null) {
    const existing = await pool.query<{ credential_id: string; transports: string | null }>(
      'SELECT credential_id, transports FROM webauthn_credentials WHERE user_id = $1',
      [options.userId],
    )
    allowCredentials = existing.rows.map((row) => ({
      id: row.credential_id,
      transports: toTransports(row.transports),
    }))
  }
  const authenticationOptions = await generateAuthenticationOptions({
    rpID: options.rpId,
    allowCredentials,
    userVerification: 'preferred',
  })
  const challengeId = await storeChallenge(pool, {
    userId: options.userId,
    challenge: authenticationOptions.challenge,
    type: 'authentication',
  })
  return { challengeId, options: authenticationOptions }
}

export async function verifyAuthentication(
  pool: Db,
  options: {
    challengeId: string
    response: AuthenticationResponseJSON
    expectedOrigin: string
    expectedRPID: string
  },
): Promise<{ ok: boolean; userId?: string }> {
  const challenge = await takeChallenge(pool, options.challengeId, 'authentication')
  if (!challenge) {
    return { ok: false }
  }
  const credentialResult = await pool.query<CredentialRow & { user_id: string }>(
    `SELECT id, user_id, credential_id, public_key, counter, transports, device_type, backed_up,
            name, created_at, last_used_at
       FROM webauthn_credentials
      WHERE credential_id = $1`,
    [options.response.id],
  )
  const credential = credentialResult.rows[0]
  if (!credential) {
    return { ok: false }
  }
  // When the challenge is bound to a user, the credential must belong to them.
  if (challenge.userId !== null && challenge.userId !== credential.user_id) {
    return { ok: false }
  }
  let verification: Awaited<ReturnType<typeof verifyAuthenticationResponse>>
  try {
    verification = await verifyAuthenticationResponse({
      response: options.response,
      expectedChallenge: challenge.challenge,
      expectedOrigin: options.expectedOrigin,
      expectedRPID: options.expectedRPID,
      credential: {
        id: credential.credential_id,
        publicKey: new Uint8Array(credential.public_key),
        counter: Number(credential.counter),
        transports: toTransports(credential.transports),
      },
      requireUserVerification: false,
    })
  } catch {
    return { ok: false }
  }
  if (!verification.verified) {
    return { ok: false }
  }
  await pool.query(
    'UPDATE webauthn_credentials SET counter = $1, last_used_at = now() WHERE id = $2',
    [verification.authenticationInfo.newCounter, credential.id],
  )
  return { ok: true, userId: credential.user_id }
}

export async function renamePasskey(
  pool: Db,
  userId: string,
  id: string,
  name: string,
): Promise<boolean> {
  const result = await pool.query(
    'UPDATE webauthn_credentials SET name = $1 WHERE id = $2 AND user_id = $3',
    [name, id, userId],
  )
  return (result.rowCount ?? 0) > 0
}

export async function deletePasskey(pool: Db, userId: string, id: string): Promise<boolean> {
  const result = await pool.query('DELETE FROM webauthn_credentials WHERE id = $1 AND user_id = $2', [
    id,
    userId,
  ])
  return (result.rowCount ?? 0) > 0
}
