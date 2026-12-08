// Federated identity provider storage.
//
// Providers are configured entirely from the administration area and stored in
// the database. Client secrets are encrypted at rest with AES-256-GCM using the
// application's `AUTH_SECRET`; they are never returned by the API.
import type { Db } from '../../common/db.js'
import { ConflictError, NotFoundError } from '../../common/errors.js'
import { decryptSecret, encryptSecret } from '../crypto.js'
import { getPreset, type ProviderKind } from './presets.js'

export interface ProviderRow {
  id: string
  slug: string
  display_name: string
  kind: ProviderKind
  enabled: boolean
  client_id: string
  client_secret: string
  scopes: string
  authorization_endpoint: string
  token_endpoint: string
  userinfo_endpoint: string | null
  issuer: string | null
  created_at: Date
  updated_at: Date
}

// Administrative representation. The client secret is deliberately omitted and
// replaced by a boolean so the UI can show whether one is set.
export interface PublicProvider {
  id: string
  slug: string
  displayName: string
  kind: ProviderKind
  enabled: boolean
  clientId: string
  scopes: string
  authorizationEndpoint: string
  tokenEndpoint: string
  userinfoEndpoint: string | null
  issuer: string | null
  hasClientSecret: boolean
  createdAt: string
  updatedAt: string
}

// The minimal shape exposed to unauthenticated clients to render sign-in
// buttons. No endpoint or credential information is revealed.
export interface LoginProvider {
  slug: string
  displayName: string
  kind: ProviderKind
}

const SELECT_COLUMNS = `id, slug, display_name, kind, enabled, client_id, client_secret, scopes,
  authorization_endpoint, token_endpoint, userinfo_endpoint, issuer, created_at, updated_at`

export function toPublicProvider(row: ProviderRow): PublicProvider {
  return {
    id: row.id,
    slug: row.slug,
    displayName: row.display_name,
    kind: row.kind,
    enabled: row.enabled,
    clientId: row.client_id,
    scopes: row.scopes,
    authorizationEndpoint: row.authorization_endpoint,
    tokenEndpoint: row.token_endpoint,
    userinfoEndpoint: row.userinfo_endpoint,
    issuer: row.issuer,
    hasClientSecret: row.client_secret.length > 0,
    createdAt: row.created_at.toISOString(),
    updatedAt: row.updated_at.toISOString(),
  }
}

export async function listProviders(pool: Db): Promise<PublicProvider[]> {
  const result = await pool.query<ProviderRow>(
    `SELECT ${SELECT_COLUMNS} FROM auth_providers ORDER BY display_name`,
  )
  return result.rows.map(toPublicProvider)
}

export async function listLoginProviders(pool: Db): Promise<LoginProvider[]> {
  const result = await pool.query<{ slug: string; display_name: string; kind: ProviderKind }>(
    `SELECT slug, display_name, kind FROM auth_providers WHERE enabled = TRUE ORDER BY display_name`,
  )
  return result.rows.map((row) => ({
    slug: row.slug,
    displayName: row.display_name,
    kind: row.kind,
  }))
}

export async function getProviderBySlug(pool: Db, slug: string): Promise<ProviderRow | null> {
  const result = await pool.query<ProviderRow>(
    `SELECT ${SELECT_COLUMNS} FROM auth_providers WHERE slug = $1`,
    [slug],
  )
  return result.rows[0] ?? null
}

export async function getProviderById(pool: Db, id: string): Promise<ProviderRow | null> {
  const result = await pool.query<ProviderRow>(
    `SELECT ${SELECT_COLUMNS} FROM auth_providers WHERE id = $1`,
    [id],
  )
  return result.rows[0] ?? null
}

// Resolves the plaintext client secret for a provider.
export function resolveClientSecret(row: ProviderRow, authSecret: string): string {
  return decryptSecret(row.client_secret, authSecret) ?? ''
}

export interface CreateProviderInput {
  slug: string
  displayName: string
  kind: ProviderKind
  enabled: boolean
  clientId: string
  clientSecret: string
  scopes: string
  authorizationEndpoint: string
  tokenEndpoint: string
  userinfoEndpoint: string | null
  issuer: string | null
}

export async function createProvider(
  pool: Db,
  input: CreateProviderInput,
  authSecret: string,
): Promise<PublicProvider> {
  try {
    const result = await pool.query<ProviderRow>(
      `INSERT INTO auth_providers
         (slug, display_name, kind, enabled, client_id, client_secret, scopes,
          authorization_endpoint, token_endpoint, userinfo_endpoint, issuer)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       RETURNING ${SELECT_COLUMNS}`,
      [
        input.slug,
        input.displayName,
        input.kind,
        input.enabled,
        input.clientId,
        encryptSecret(input.clientSecret, authSecret),
        input.scopes,
        input.authorizationEndpoint,
        input.tokenEndpoint,
        input.userinfoEndpoint,
        input.issuer,
      ],
    )
    const row = result.rows[0]
    if (!row) {
      throw new Error('Provider insert returned no row.')
    }
    return toPublicProvider(row)
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ConflictError('A provider with this slug already exists.')
    }
    throw error
  }
}

export interface UpdateProviderInput {
  displayName?: string
  enabled?: boolean
  clientId?: string
  clientSecret?: string
  scopes?: string
  authorizationEndpoint?: string
  tokenEndpoint?: string
  userinfoEndpoint?: string | null
  issuer?: string | null
}

export async function updateProvider(
  pool: Db,
  id: string,
  input: UpdateProviderInput,
  authSecret: string,
): Promise<PublicProvider> {
  const current = await getProviderById(pool, id)
  if (!current) {
    throw new NotFoundError('The provider was not found.')
  }
  const clientSecret =
    input.clientSecret === undefined
      ? current.client_secret
      : encryptSecret(input.clientSecret, authSecret)
  const result = await pool.query<ProviderRow>(
    `UPDATE auth_providers
        SET display_name = $1, enabled = $2, client_id = $3, client_secret = $4,
            scopes = $5, authorization_endpoint = $6, token_endpoint = $7,
            userinfo_endpoint = $8, issuer = $9, updated_at = now()
      WHERE id = $10
      RETURNING ${SELECT_COLUMNS}`,
    [
      input.displayName ?? current.display_name,
      input.enabled ?? current.enabled,
      input.clientId ?? current.client_id,
      clientSecret,
      input.scopes ?? current.scopes,
      input.authorizationEndpoint ?? current.authorization_endpoint,
      input.tokenEndpoint ?? current.token_endpoint,
      input.userinfoEndpoint === undefined ? current.userinfo_endpoint : input.userinfoEndpoint,
      input.issuer === undefined ? current.issuer : input.issuer,
      id,
    ],
  )
  const row = result.rows[0]
  if (!row) {
    throw new Error('Provider update returned no row.')
  }
  return toPublicProvider(row)
}

export async function deleteProvider(pool: Db, id: string): Promise<void> {
  const result = await pool.query('DELETE FROM auth_providers WHERE id = $1', [id])
  if ((result.rowCount ?? 0) === 0) {
    throw new NotFoundError('The provider was not found.')
  }
}

// Whether a provider's consent screen must be reached via a form POST response.
export function usesFormPost(kind: ProviderKind): boolean {
  return getPreset(kind).usesFormPost
}

// Whether the email address is delivered exclusively inside the id_token.
export function emailFromIdToken(kind: ProviderKind): boolean {
  return getPreset(kind).emailFromIdToken
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: string }).code === '23505'
  )
}
