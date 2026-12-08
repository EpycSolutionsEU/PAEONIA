// Short-lived OAuth authorization requests.
//
// Starting a federated sign-in stores the CSRF `state`, the PKCE code verifier
// and the OIDC nonce. The record is single-use: the callback consumes it
// atomically, so a replayed `state` is rejected. When the request was started
// by an authenticated user (account linking) the target user id is stored too.
import type { Db } from '../../common/db.js'

export interface AuthorizationRequestRecord {
  id: string
  providerId: string
  state: string
  codeVerifier: string
  nonce: string
  redirectUri: string
  linkUserId: string | null
}

export async function createAuthorizationRequestRecord(
  pool: Db,
  input: {
    state: string
    providerId: string
    codeVerifier: string
    nonce: string
    redirectUri: string
    linkUserId?: string | null
    ttlMs: number
  },
): Promise<void> {
  await pool.query(
    `INSERT INTO oauth_authorization_requests
       (state, provider_id, code_verifier, nonce, redirect_uri, link_user_id, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      input.state,
      input.providerId,
      input.codeVerifier,
      input.nonce,
      input.redirectUri,
      input.linkUserId ?? null,
      new Date(Date.now() + input.ttlMs),
    ],
  )
}

// Atomically consumes (deletes) the request for `state`. Returns null when the
// state is unknown or expired, which the caller MUST treat as a CSRF failure.
export async function consumeAuthorizationRequest(
  pool: Db,
  state: string,
): Promise<AuthorizationRequestRecord | null> {
  const result = await pool.query<{
    id: string
    provider_id: string
    state: string
    code_verifier: string
    nonce: string
    redirect_uri: string
    link_user_id: string | null
  }>(
    `DELETE FROM oauth_authorization_requests
      WHERE state = $1 AND expires_at > now()
      RETURNING id, provider_id, state, code_verifier, nonce, redirect_uri, link_user_id`,
    [state],
  )
  const row = result.rows[0]
  if (!row) {
    return null
  }
  return {
    id: row.id,
    providerId: row.provider_id,
    state: row.state,
    codeVerifier: row.code_verifier,
    nonce: row.nonce,
    redirectUri: row.redirect_uri,
    linkUserId: row.link_user_id,
  }
}

// Deletes expired requests. Called opportunistically before a new request is
// created to keep the table small.
export async function purgeExpiredAuthorizationRequests(pool: Db): Promise<void> {
  await pool.query('DELETE FROM oauth_authorization_requests WHERE expires_at < now()')
}
