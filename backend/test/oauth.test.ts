// Unit tests for the federated sign-in building blocks: the PKCE challenge,
// the authorization URL and provider presets. These functions are pure, so
// they are exercised without a database or network.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  buildAuthorizationUrl,
  codeChallenge,
  createAuthorizationRequest,
} from '../src/auth/oauth/flow.js'
import type { ProviderRow } from '../src/auth/oauth/providers.js'
import { PROVIDER_KINDS, getPreset } from '../src/auth/oauth/presets.js'
import { emailFromIdToken, usesFormPost } from '../src/auth/oauth/providers.js'

function makeProvider(overrides: Partial<ProviderRow> = {}): ProviderRow {
  return {
    id: 'provider-1',
    slug: 'google',
    display_name: 'Google',
    kind: 'google',
    enabled: true,
    client_id: 'client-123',
    client_secret: '',
    scopes: 'openid email profile',
    authorization_endpoint: 'https://accounts.google.com/o/oauth2/v2/auth',
    token_endpoint: 'https://oauth2.googleapis.com/token',
    userinfo_endpoint: 'https://openidconnect.googleapis.com/v1/userinfo',
    issuer: 'https://accounts.google.com',
    created_at: new Date(0),
    updated_at: new Date(0),
    ...overrides,
  }
}

test('codeChallenge matches the RFC 7636 S256 example', () => {
  const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'
  assert.equal(codeChallenge(verifier), 'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM')
})

test('createAuthorizationRequest returns distinct, non-empty values', () => {
  const first = createAuthorizationRequest()
  const second = createAuthorizationRequest()
  for (const request of [first, second]) {
    assert.ok(request.state.length >= 16)
    assert.ok(request.codeVerifier.length >= 32)
    assert.ok(request.nonce.length >= 16)
  }
  assert.notEqual(first.state, second.state)
  assert.notEqual(first.codeVerifier, second.codeVerifier)
  assert.notEqual(first.nonce, second.nonce)
})

test('buildAuthorizationUrl sets the PKCE parameters', () => {
  const url = new URL(
    buildAuthorizationUrl(makeProvider(), {
      redirectUri: 'https://api.example.com/auth/oauth/google/callback',
      state: 'state-value',
      codeChallenge: 'challenge-value',
      nonce: 'nonce-value',
    }),
  )
  assert.equal(url.origin + url.pathname, 'https://accounts.google.com/o/oauth2/v2/auth')
  assert.equal(url.searchParams.get('response_type'), 'code')
  assert.equal(url.searchParams.get('client_id'), 'client-123')
  assert.equal(url.searchParams.get('state'), 'state-value')
  assert.equal(url.searchParams.get('code_challenge'), 'challenge-value')
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256')
  assert.equal(url.searchParams.get('nonce'), 'nonce-value')
  assert.equal(url.searchParams.get('scope'), 'openid email profile')
  // Google is a normal OAuth 2.0 redirect provider.
  assert.equal(url.searchParams.get('response_mode'), null)
})

test('buildAuthorizationUrl requests form_post for Apple', () => {
  const url = new URL(
    buildAuthorizationUrl(makeProvider({ kind: 'apple', slug: 'apple' }), {
      redirectUri: 'https://api.example.com/auth/oauth/apple/callback',
      state: 's',
      codeChallenge: 'c',
      nonce: 'n',
    }),
  )
  assert.equal(url.searchParams.get('response_mode'), 'form_post')
})

test('provider presets describe the built-in kinds', () => {
  assert.deepEqual([...PROVIDER_KINDS], ['google', 'github', 'microsoft', 'apple', 'oidc'])
  assert.equal(getPreset('oidc').authorizationEndpoint, '')
  assert.equal(usesFormPost('apple'), true)
  assert.equal(usesFormPost('google'), false)
  assert.equal(emailFromIdToken('apple'), true)
  assert.equal(emailFromIdToken('github'), false)
})
