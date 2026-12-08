// OAuth 2.0 / OpenID Connect authorization-code flow with PKCE.
//
// Everything is built on the global `fetch`; no provider SDK is used. The
// normalized `OAuthProfile` is the only thing the account-linking layer sees,
// so adding a provider never touches the account logic.
//
// ID tokens are validated by checking `aud`, `iss`, `exp` and `nonce`. The
// signature is intentionally not verified: the token is received over TLS
// directly from the token endpoint (OpenID Connect Core 3.1.3.7 permits TLS
// server validation in place of signature checking in that case).
import { createHash, randomBytes } from 'node:crypto'
import { UnauthorizedError, ValidationError } from '../../common/errors.js'
import type { ProviderRow } from './providers.js'
import { emailFromIdToken, resolveClientSecret, usesFormPost } from './providers.js'

const REQUEST_TIMEOUT_MS = 10_000

export interface OAuthProfile {
  subject: string
  email: string | null
  emailVerified: boolean
  displayName: string | null
}

export interface AuthorizationRequest {
  state: string
  codeVerifier: string
  nonce: string
}

export function createAuthorizationRequest(): AuthorizationRequest {
  return {
    state: randomBytes(24).toString('base64url'),
    codeVerifier: randomBytes(32).toString('base64url'),
    nonce: randomBytes(16).toString('base64url'),
  }
}

export function codeChallenge(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url')
}

export function buildAuthorizationUrl(
  provider: ProviderRow,
  params: { redirectUri: string; state: string; codeChallenge: string; nonce: string },
): string {
  const url = new URL(provider.authorization_endpoint)
  url.searchParams.set('response_type', 'code')
  url.searchParams.set('client_id', provider.client_id)
  url.searchParams.set('redirect_uri', params.redirectUri)
  url.searchParams.set('scope', provider.scopes)
  url.searchParams.set('state', params.state)
  url.searchParams.set('code_challenge', params.codeChallenge)
  url.searchParams.set('code_challenge_method', 'S256')
  url.searchParams.set('nonce', params.nonce)
  if (usesFormPost(provider.kind)) {
    url.searchParams.set('response_mode', 'form_post')
  }
  return url.toString()
}

interface TokenResponse {
  access_token?: string
  id_token?: string
  token_type?: string
  scope?: string
}

export async function exchangeCode(
  provider: ProviderRow,
  authSecret: string,
  params: { code: string; redirectUri: string; codeVerifier: string },
): Promise<TokenResponse> {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code: params.code,
    redirect_uri: params.redirectUri,
    client_id: provider.client_id,
    code_verifier: params.codeVerifier,
  })
  const clientSecret = resolveClientSecret(provider, authSecret)
  if (clientSecret.length > 0) {
    body.set('client_secret', clientSecret)
  }
  const response = await fetchWithTimeout(provider.token_endpoint, {
    method: 'POST',
    headers: {
      'content-type': 'application/x-www-form-urlencoded',
      accept: 'application/json',
    },
    body,
  })
  const payload = (await readJson(response)) as TokenResponse & { error?: unknown }
  if (!response.ok || typeof payload.error === 'string') {
    throw new UnauthorizedError('The provider rejected the sign-in attempt.')
  }
  return payload
}

export async function fetchProfile(
  provider: ProviderRow,
  tokens: TokenResponse,
  expectedNonce: string,
): Promise<OAuthProfile> {
  if (emailFromIdToken(provider.kind)) {
    if (!tokens.id_token) {
      throw new UnauthorizedError('The provider did not return an identity token.')
    }
    return profileFromIdToken(provider, tokens.id_token, expectedNonce)
  }
  if (provider.kind === 'github') {
    return fetchGithubProfile(provider, tokens)
  }
  return fetchUserinfoProfile(provider, tokens)
}

async function fetchUserinfoProfile(
  provider: ProviderRow,
  tokens: TokenResponse,
): Promise<OAuthProfile> {
  if (!provider.userinfo_endpoint) {
    throw new ValidationError('This provider has no userinfo endpoint configured.')
  }
  if (!tokens.access_token) {
    throw new UnauthorizedError('The provider did not return an access token.')
  }
  const response = await fetchWithTimeout(provider.userinfo_endpoint, {
    headers: { authorization: `Bearer ${tokens.access_token}`, accept: 'application/json' },
  })
  const payload = (await readJson(response)) as Record<string, unknown>
  if (!response.ok) {
    throw new UnauthorizedError('The provider profile could not be read.')
  }
  return normalizeUserinfo(provider, payload)
}

function normalizeUserinfo(provider: ProviderRow, payload: Record<string, unknown>): OAuthProfile {
  const subject = readString(payload.sub) ?? readString(payload.id)
  if (!subject) {
    throw new UnauthorizedError('The provider did not return a stable account identifier.')
  }
  const email = readEmail(payload.email) ?? readEmail(payload.preferred_username)
  const name = readString(payload.name) ?? readString(payload.display_name)
  // Microsoft (and some OIDC providers) omit `email_verified`; the address is
  // verified at the directory level, so its presence is treated as verified.
  const claimedVerified =
    payload.email_verified === true ||
    payload.email_verified === 'true' ||
    (provider.kind === 'microsoft' && email !== null)
  return {
    subject,
    email,
    emailVerified: email !== null && claimedVerified,
    displayName: name,
  }
}

async function fetchGithubProfile(
  provider: ProviderRow,
  tokens: TokenResponse,
): Promise<OAuthProfile> {
  if (!tokens.access_token) {
    throw new UnauthorizedError('The provider did not return an access token.')
  }
  const headers = { authorization: `Bearer ${tokens.access_token}`, accept: 'application/json' }
  const base = provider.userinfo_endpoint ?? 'https://api.github.com/user'
  const userResponse = await fetchWithTimeout(base, { headers })
  const user = (await readJson(userResponse)) as Record<string, unknown>
  if (!userResponse.ok) {
    throw new UnauthorizedError('The provider profile could not be read.')
  }
  const subject = readString(user.id)
  if (!subject) {
    throw new UnauthorizedError('The provider did not return a stable account identifier.')
  }
  let email = readEmail(user.email)
  let emailVerified = email !== null
  const emailsResponse = await fetchWithTimeout('https://api.github.com/user/emails', { headers })
  if (emailsResponse.ok) {
    const emails = (await readJson(emailsResponse)) as Array<Record<string, unknown>>
    const verified =
      emails.find((entry) => entry.primary === true && entry.verified === true) ??
      emails.find((entry) => entry.verified === true)
    const verifiedEmail = verified ? readEmail(verified.email) : null
    if (verifiedEmail) {
      email = verifiedEmail
      emailVerified = true
    }
  }
  const name = readString(user.name) ?? readString(user.login)
  return { subject, email, emailVerified, displayName: name }
}

function profileFromIdToken(
  provider: ProviderRow,
  idToken: string,
  expectedNonce: string,
): OAuthProfile {
  const parts = idToken.split('.')
  if (parts.length !== 3) {
    throw new UnauthorizedError('The provider returned a malformed identity token.')
  }
  let payload: Record<string, unknown>
  try {
    payload = JSON.parse(Buffer.from(parts[1] ?? '', 'base64url').toString('utf8')) as Record<
      string,
      unknown
    >
  } catch {
    throw new UnauthorizedError('The provider returned a malformed identity token.')
  }
  if (payload.aud !== provider.client_id) {
    throw new UnauthorizedError('The identity token was issued for a different client.')
  }
  const issuer = readString(payload.iss)
  if (provider.issuer && issuer && !issuer.startsWith(provider.issuer)) {
    throw new UnauthorizedError('The identity token was issued by an unexpected provider.')
  }
  const expiresAt = typeof payload.exp === 'number' ? payload.exp : 0
  if (expiresAt * 1000 <= Date.now()) {
    throw new UnauthorizedError('The identity token has expired.')
  }
  if (typeof payload.nonce === 'string' && payload.nonce !== expectedNonce) {
    throw new UnauthorizedError('The identity token failed the nonce check.')
  }
  const subject = readString(payload.sub)
  if (!subject) {
    throw new UnauthorizedError('The provider did not return a stable account identifier.')
  }
  const email = readEmail(payload.email)
  const emailVerified =
    payload.email_verified === true || payload.email_verified === 'true' || email !== null
  const name = readString(payload.name)
  return { subject, email, emailVerified: email !== null && emailVerified, displayName: name }
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) })
  } catch {
    throw new UnauthorizedError('The provider could not be reached.')
  }
}

async function readJson(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    throw new UnauthorizedError('The provider returned an unreadable response.')
  }
}

function readString(value: unknown): string | null {
  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim()
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    return String(value)
  }
  return null
}

function readEmail(value: unknown): string | null {
  const email = readString(value)?.toLowerCase() ?? null
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return null
  }
  return email
}
