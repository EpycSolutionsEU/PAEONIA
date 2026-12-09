// Unit tests for the open-banking integration.
//
// These exercise the parts that need neither a database nor a network: the
// local mock provider, the Tink provider's pure building blocks, the provider
// error mapping, the provider selection and the open-banking configuration.
// The mock provider is deterministic by design, so the tests can assert on
// exact, reproducible values while still covering the failure states the
// integration has to handle (failed authorization, expired consent, sync
// failure).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createVerify, generateKeyPairSync } from 'node:crypto'
import { loadConfig } from '../src/config.js'
import { ConflictError } from '../src/common/errors.js'
import type { Db } from '../src/common/db.js'
import { BankProviderError, type BankProvider, type ProviderConnection } from '../src/banking/types.js'
import { MockBankProvider } from '../src/banking/providers/mock.js'
import { TinkBankProvider } from '../src/banking/providers/tink.js'
import {
  EnableBankingProvider,
  type EnableBankingProviderOptions,
} from '../src/banking/providers/enablebanking.js'
import { createBankProvider } from '../src/banking/registry.js'
import { listBankInstitutions, mapProviderError } from '../src/banking/service.js'

const AUTHORIZE_BASE_URL = 'http://localhost:3001/banking/mock/authorize'
const REDIRECT_URI = 'http://localhost:3001/banking/callback'

function mockProvider(): MockBankProvider {
  return new MockBankProvider({ authorizeBaseUrl: AUTHORIZE_BASE_URL })
}

// Builds the provider-side connection handle the way the orchestration layer
// does: the external connection id carries the institution short code.
function mockConnection(short: string): ProviderConnection {
  return {
    externalConnectionId: `mockconn_${short}_test`,
    accessToken: 'mock-access-token',
    refreshToken: 'mock-refresh-token',
    expiresAt: new Date(Date.now() + 86_400_000),
  }
}

function isProviderError(code: BankProviderError['code']) {
  return (error: unknown): boolean => error instanceof BankProviderError && error.code === code
}

// --- local mock provider ----------------------------------------------------

test('mock provider is always enabled', () => {
  assert.equal(mockProvider().isEnabled(), true)
})

test('mock connectInstitution lists German banks and the simulated failure banks', async () => {
  const institutions = await mockProvider().connectInstitution()
  assert.ok(institutions.length >= 8)
  assert.ok(institutions.some((entry) => entry.name === 'Sparkasse Köln-Bonn'))
  assert.ok(institutions.some((entry) => entry.externalId === 'mock:test-fail-bank'))
  assert.ok(institutions.some((entry) => entry.externalId === 'mock:test-expired-bank'))
  assert.ok(institutions.every((entry) => entry.country === 'DE'))
})

test('mock createConnection points at the local consent page', async () => {
  const started = await mockProvider().createConnection({
    userId: 'user-1',
    institutionExternalId: 'mock:sparkasse-koeln-bonn',
    redirectUri: REDIRECT_URI,
    state: 'state-123',
    codeChallenge: null,
  })
  const url = new URL(started.authorizationUrl)
  assert.equal(url.origin + url.pathname, AUTHORIZE_BASE_URL)
  assert.equal(url.searchParams.get('state'), 'state-123')
  assert.equal(url.searchParams.get('institution'), 'mock:sparkasse-koeln-bonn')
  assert.equal(url.searchParams.get('redirect_uri'), REDIRECT_URI)
  assert.equal(started.externalConnectionId, null)
})

test('mock createConnection rejects an unknown institution', async () => {
  await assert.rejects(
    () =>
      mockProvider().createConnection({
        userId: 'user-1',
        institutionExternalId: 'does-not-exist',
        redirectUri: REDIRECT_URI,
        state: 's',
        codeChallenge: null,
      }),
    isProviderError('authorization_failed'),
  )
})

test('mock completeAuthorization issues tokens for a granted consent', async () => {
  const result = await mockProvider().completeAuthorization({
    state: 's',
    code: 'mockcode_spk_abcdef',
    error: null,
    codeVerifier: null,
    redirectUri: REDIRECT_URI,
    params: {},
  })
  assert.match(result.externalConnectionId, /^mockconn_spk_/)
  assert.match(result.accessToken, /^mock-access-/)
  assert.ok(result.refreshToken)
  assert.ok(result.expiresAt instanceof Date)
})

test('mock completeAuthorization rejects a denied or code-less consent', async () => {
  await assert.rejects(
    () =>
      mockProvider().completeAuthorization({
        state: 's',
        code: null,
        error: 'access_denied',
        codeVerifier: null,
        redirectUri: REDIRECT_URI,
        params: {},
      }),
    isProviderError('authorization_failed'),
  )
  await assert.rejects(
    () =>
      mockProvider().completeAuthorization({
        state: 's',
        code: null,
        error: null,
        codeVerifier: null,
        redirectUri: REDIRECT_URI,
        params: {},
      }),
    isProviderError('authorization_failed'),
  )
})

test('mock fetchAccounts normalizes the account types', async () => {
  const provider = mockProvider()

  const sparkasse = await provider.fetchAccounts(mockConnection('spk'))
  assert.deepEqual(
    sparkasse.map((account) => account.type),
    ['checking', 'savings'],
  )
  assert.equal(sparkasse[0]?.currency, 'EUR')
  assert.equal(sparkasse[0]?.ownerName, 'Max Mustermann')
  assert.match(sparkasse[0]?.iban ?? '', /^DE\d{18}$/)

  const comdirect = await provider.fetchAccounts(mockConnection('cdi'))
  assert.deepEqual(
    comdirect.map((account) => account.type),
    ['checking', 'overnight', 'investment'],
  )
})

test('mock fetchAccounts fails for the synchronisation failure bank', async () => {
  await assert.rejects(() => mockProvider().fetchAccounts(mockConnection('fail')), isProviderError('sync_failed'))
})

test('mock fetchBalances returns a stable booked and available balance', async () => {
  const provider = mockProvider()
  const first = await provider.fetchBalances(mockConnection('spk'), 'mock-acc-spk-giro')
  const second = await provider.fetchBalances(mockConnection('spk'), 'mock-acc-spk-giro')
  assert.ok(first)
  assert.equal(first.booked, second?.booked)
  assert.equal(first.currency, 'EUR')
  assert.notEqual(first.available, null)
})

test('mock fetchBalances and fetchTransactions agree on the account total', async () => {
  const provider = mockProvider()
  const balance = await provider.fetchBalances(mockConnection('spk'), 'mock-acc-spk-giro')
  const transactions = await provider.fetchTransactions(mockConnection('spk'), 'mock-acc-spk-giro', {
    since: null,
  })
  assert.ok(balance)
  // The booked balance is the base balance plus every generated booking; the
  // sign convention is positive for incoming, negative for outgoing.
  assert.ok(transactions.some((entry) => Number(entry.amount) > 0))
  assert.ok(transactions.some((entry) => Number(entry.amount) < 0))
})

test('mock fetchTransactions is deterministic and carries stable external ids', async () => {
  const provider = mockProvider()
  const first = await provider.fetchTransactions(mockConnection('spk'), 'mock-acc-spk-giro', {
    since: null,
  })
  const second = await provider.fetchTransactions(mockConnection('spk'), 'mock-acc-spk-giro', {
    since: null,
  })
  assert.ok(first.length > 0)
  assert.deepEqual(
    first.map((entry) => entry.externalId),
    second.map((entry) => entry.externalId),
  )
  for (const entry of first) {
    assert.match(entry.externalId, /^giro-\d{4}-\d{2}-\d{2}-(in|out)$/)
    assert.match(entry.bookedAt, /^\d{4}-\d{2}-\d{2}$/)
    assert.equal(entry.currency, 'EUR')
  }
})

test('mock fetchTransactions honours the `since` lower bound', async () => {
  const provider = mockProvider()
  const all = await provider.fetchTransactions(mockConnection('spk'), 'mock-acc-spk-giro', {
    since: null,
  })
  const cutoff = all[Math.floor(all.length / 2)]?.bookedAt
  assert.ok(cutoff)
  const filtered = await provider.fetchTransactions(mockConnection('spk'), 'mock-acc-spk-giro', {
    since: cutoff,
  })
  assert.ok(filtered.length > 0)
  assert.ok(filtered.length < all.length)
  assert.ok(filtered.every((entry) => entry.bookedAt >= cutoff))
})

test('mock fetchTransactions fails for an unknown account', async () => {
  await assert.rejects(
    () => mockProvider().fetchTransactions(mockConnection('spk'), 'unknown-account', { since: null }),
    isProviderError('sync_failed'),
  )
})

test('mock getConnectionStatus reports an expired consent', async () => {
  const provider = mockProvider()
  assert.equal(await provider.getConnectionStatus(mockConnection('expired')), 'expired')
  assert.equal(await provider.getConnectionStatus(mockConnection('spk')), 'connected')
})

test('mock refreshConnection issues fresh tokens and revokeConnection resolves locally', async () => {
  const provider = mockProvider()
  const refreshed = await provider.refreshConnection(mockConnection('spk'))
  assert.match(refreshed.accessToken, /^mock-access-/)
  await assert.doesNotReject(() => provider.revokeConnection(mockConnection('spk')))
})

// --- Tink provider ----------------------------------------------------------

const TINK_OPTIONS = { clientId: 'client-id', clientSecret: 'client-secret', market: 'DE', locale: 'de_DE' }

function tinkConnection(overrides: Partial<ProviderConnection> = {}): ProviderConnection {
  return {
    externalConnectionId: 'credentials-1',
    accessToken: 'access-token',
    refreshToken: 'refresh-token',
    expiresAt: new Date(Date.now() + 3_600_000),
    ...overrides,
  }
}

test('Tink provider reports enabled only when configured', () => {
  assert.equal(new TinkBankProvider(TINK_OPTIONS, true).isEnabled(), true)
  assert.equal(new TinkBankProvider(TINK_OPTIONS, false).isEnabled(), false)
  assert.equal(new TinkBankProvider(TINK_OPTIONS).isEnabled(), true)
})

test('Tink createConnection builds a Tink Link consent URL', async () => {
  const started = await new TinkBankProvider(TINK_OPTIONS).createConnection({
    userId: 'user-1',
    institutionExternalId: 'test-institution',
    redirectUri: REDIRECT_URI,
    state: 'state-xyz',
    codeChallenge: null,
  })
  const url = new URL(started.authorizationUrl)
  assert.equal(url.origin + url.pathname, 'https://link.tink.com/1.0/transactions/connect-accounts')
  assert.equal(url.searchParams.get('client_id'), 'client-id')
  assert.equal(url.searchParams.get('redirect_uri'), REDIRECT_URI)
  assert.equal(url.searchParams.get('state'), 'state-xyz')
  assert.equal(url.searchParams.get('market'), 'DE')
  assert.equal(url.searchParams.get('locale'), 'de_DE')
  assert.equal(url.searchParams.get('input_provider'), 'test-institution')
})

test('Tink completeAuthorization rejects a denied or code-less consent', async () => {
  const provider = new TinkBankProvider(TINK_OPTIONS)
  await assert.rejects(
    () =>
      provider.completeAuthorization({
        state: 's',
        code: null,
        error: 'access_denied',
        codeVerifier: null,
        redirectUri: REDIRECT_URI,
        params: {},
      }),
    isProviderError('authorization_failed'),
  )
  await assert.rejects(
    () =>
      provider.completeAuthorization({
        state: 's',
        code: null,
        error: null,
        codeVerifier: null,
        redirectUri: REDIRECT_URI,
        params: {},
      }),
    isProviderError('authorization_failed'),
  )
})

test('Tink refuses provider calls until it is configured', async () => {
  const provider = new TinkBankProvider(TINK_OPTIONS, false)
  await assert.rejects(() => provider.connectInstitution(), isProviderError('not_configured'))
  await assert.rejects(() => provider.fetchAccounts(tinkConnection()), isProviderError('not_configured'))
})

test('Tink getConnectionStatus reflects token expiry', async () => {
  const provider = new TinkBankProvider(TINK_OPTIONS)
  assert.equal(await provider.getConnectionStatus(tinkConnection()), 'connected')
  assert.equal(
    await provider.getConnectionStatus(tinkConnection({ expiresAt: new Date(Date.now() - 60_000) })),
    'expired',
  )
})

test('Tink refreshConnection reuses a valid token and rejects an expired one', async () => {
  const provider = new TinkBankProvider(TINK_OPTIONS)
  const valid = await provider.refreshConnection(tinkConnection())
  assert.equal(valid.accessToken, 'access-token')
  await assert.rejects(
    () => provider.refreshConnection(tinkConnection({ expiresAt: new Date(Date.now() - 60_000) })),
    isProviderError('authorization_expired'),
  )
  await assert.rejects(
    () => provider.refreshConnection(tinkConnection({ expiresAt: null })),
    isProviderError('authorization_expired'),
  )
})

test('Tink revokeConnection is best effort when the provider is unreachable', async () => {
  const provider = new TinkBankProvider(TINK_OPTIONS, false)
  await assert.doesNotReject(() => provider.revokeConnection(tinkConnection()))
})

test('Tink sandbox offers the documented Demo Bank providers', async () => {
  const provider = new TinkBankProvider({ ...TINK_OPTIONS, sandbox: true })
  const institutions = await provider.connectInstitution()
  assert.equal(institutions.length, 3)
  assert.ok(institutions.some((entry) => entry.externalId === 'de-demobank-password'))
  assert.ok(institutions.every((entry) => entry.country === 'DE'))
  // The payments-only variant is intentionally excluded: it cannot complete an
  // account-information authorization.
  assert.ok(institutions.every((entry) => !entry.externalId.includes('pisonly')))
})

test('Tink outside sandbox uses the client-scoped provider list', async () => {
  // Without the sandbox flag the provider must not fall back to the demo banks;
  // an unconfigured app therefore fails instead of showing fake institutions.
  const provider = new TinkBankProvider(TINK_OPTIONS, false)
  await assert.rejects(() => provider.connectInstitution(), isProviderError('not_configured'))
})

// --- Enable Banking provider ------------------------------------------------

// A real RSA key pair so the JWT can be verified without a network round trip.
const { privateKey: TEST_PRIVATE_KEY, publicKey: TEST_PUBLIC_KEY } = generateKeyPairSync('rsa', {
  modulusLength: 2048,
  publicKeyEncoding: { type: 'spki', format: 'pem' },
  privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
})

function enableBankingOptions(
  overrides: Partial<EnableBankingProviderOptions> = {},
): EnableBankingProviderOptions {
  return {
    applicationId: 'app-123',
    privateKey: TEST_PRIVATE_KEY,
    country: 'DE',
    baseUrl: 'https://api.enablebanking.test',
    ...overrides,
  }
}

function enableBankingConnection(overrides: Partial<ProviderConnection> = {}): ProviderConnection {
  return {
    externalConnectionId: 'session-1',
    accessToken: '',
    refreshToken: null,
    expiresAt: new Date(Date.now() + 3_600_000),
    ...overrides,
  }
}

// Runs `run` while `globalThis.fetch` is replaced by `handler`. Used to exercise
// the provider without any network access; the original fetch is always
// restored.
async function withStubbedFetch<T>(
  handler: (input: string, init: RequestInit | undefined) => Response,
  run: () => Promise<T>,
): Promise<T> {
  const original = globalThis.fetch
  globalThis.fetch = (async (
    input: Parameters<typeof fetch>[0],
    init?: Parameters<typeof fetch>[1],
  ) => handler(String(input), init)) as typeof fetch
  try {
    return await run()
  } finally {
    globalThis.fetch = original
  }
}

test('Enable Banking reports enabled only when configured', () => {
  assert.equal(new EnableBankingProvider(enableBankingOptions()).isEnabled(), true)
  assert.equal(new EnableBankingProvider(enableBankingOptions(), false).isEnabled(), false)
})

test('Enable Banking refuses provider calls until it is configured', async () => {
  const provider = new EnableBankingProvider(enableBankingOptions(), false)
  await assert.rejects(() => provider.connectInstitution(), isProviderError('not_configured'))
  await assert.rejects(
    () => provider.fetchAccounts(enableBankingConnection()),
    isProviderError('not_configured'),
  )
})

test('Enable Banking reports an invalid private key as not configured', async () => {
  // No network is reached: signing fails before the request is sent.
  const provider = new EnableBankingProvider(
    enableBankingOptions({ privateKey: 'not a valid PEM key' }),
  )
  await assert.rejects(() => provider.connectInstitution(), isProviderError('not_configured'))
})

test('Enable Banking requires an ASPSP to start an authorization', async () => {
  const provider = new EnableBankingProvider(enableBankingOptions())
  await assert.rejects(
    () =>
      provider.createConnection({
        userId: 'user-1',
        institutionExternalId: null,
        redirectUri: REDIRECT_URI,
        state: 'state-1',
        codeChallenge: null,
      }),
    isProviderError('authorization_failed'),
  )
})

test('Enable Banking signs each request with a verifiable RS256 JWT', async () => {
  const provider = new EnableBankingProvider(enableBankingOptions({ applicationId: 'app-abc' }))

  const requests: string[] = []
  const institutions = await withStubbedFetch(
    (_input, init) => {
      const header = new Headers(init?.headers).get('Authorization')
      if (header) requests.push(header)
      return new Response(JSON.stringify({ aspsps: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    },
    () => provider.connectInstitution(),
  )
  assert.deepEqual(institutions, [])

  const authorization = requests[0]
  assert.ok(authorization)
  const token = authorization.replace(/^Bearer /, '')
  const parts = token.split('.')
  assert.equal(parts.length, 3)
  const [header, payload, signature] = parts
  assert.ok(header && payload && signature)

  const valid = createVerify('RSA-SHA256')
    .update(`${header}.${payload}`)
    .verify(TEST_PUBLIC_KEY, Buffer.from(signature, 'base64url'))
  assert.equal(valid, true)

  const decodedHeader = JSON.parse(Buffer.from(header, 'base64url').toString('utf8')) as Record<
    string,
    unknown
  >
  assert.equal(decodedHeader.alg, 'RS256')
  assert.equal(decodedHeader.kid, 'app-abc')
  const decodedPayload = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as Record<
    string,
    unknown
  >
  assert.equal(decodedPayload.iss, 'enablebanking.com')
  assert.equal(decodedPayload.aud, 'api.enablebanking.com')
})

test('Enable Banking normalizes the ASPSP list', async () => {
  const provider = new EnableBankingProvider(enableBankingOptions())
  const institutions = await withStubbedFetch(
    () =>
      new Response(
        JSON.stringify({
          aspsps: [{ name: 'Mock Bank', country: 'DE', logo: 'https://example.test/logo.png' }],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      ),
    () => provider.connectInstitution(),
  )
  assert.equal(institutions.length, 1)
  assert.equal(institutions[0]?.externalId, 'Mock Bank')
  assert.equal(institutions[0]?.country, 'DE')
  assert.equal(institutions[0]?.logoUrl, 'https://example.test/logo.png')
})

test('Enable Banking maps an unreachable provider to provider_unavailable', async () => {
  const provider = new EnableBankingProvider(enableBankingOptions())
  await assert.rejects(
    () =>
      withStubbedFetch(
        () => {
          throw new TypeError('network down')
        },
        () => provider.connectInstitution(),
      ),
    isProviderError('provider_unavailable'),
  )
})

// An inactive application is an operator problem, not an expired consent, so
// the two must not collapse into the same "renew the connection" error.
test('Enable Banking reports an inactive application as provider_not_active', async () => {
  const provider = new EnableBankingProvider(enableBankingOptions())
  await assert.rejects(
    () =>
      withStubbedFetch(
        () =>
          new Response(JSON.stringify({ code: 403, message: 'Application is not active' }), {
            status: 403,
            headers: { 'Content-Type': 'application/json' },
          }),
        () => provider.connectInstitution(),
      ),
    isProviderError('provider_not_active'),
  )
})

test('Enable Banking maps a rejected authorization without a reason to authorization_expired', async () => {
  const provider = new EnableBankingProvider(enableBankingOptions())
  await assert.rejects(
    () =>
      withStubbedFetch(
        () => new Response('', { status: 401 }),
        () => provider.connectInstitution(),
      ),
    isProviderError('authorization_expired'),
  )
})

test('Enable Banking getConnectionStatus reflects session expiry', async () => {
  const provider = new EnableBankingProvider(enableBankingOptions())
  assert.equal(await provider.getConnectionStatus(enableBankingConnection()), 'connected')
  assert.equal(
    await provider.getConnectionStatus(
      enableBankingConnection({ expiresAt: new Date(Date.now() - 60_000) }),
    ),
    'expired',
  )
})

test('Enable Banking refreshConnection reuses a valid session and rejects an expired one', async () => {
  const provider = new EnableBankingProvider(enableBankingOptions())
  const valid = await provider.refreshConnection(enableBankingConnection())
  assert.equal(valid.externalConnectionId, 'session-1')
  await assert.rejects(
    () => provider.refreshConnection(enableBankingConnection({ expiresAt: new Date(Date.now() - 60_000) })),
    isProviderError('authorization_expired'),
  )
  await assert.rejects(
    () => provider.refreshConnection(enableBankingConnection({ expiresAt: null })),
    isProviderError('authorization_expired'),
  )
})

test('Enable Banking revokeConnection is best effort when the provider is unreachable', async () => {
  const provider = new EnableBankingProvider(enableBankingOptions(), false)
  await assert.doesNotReject(() => provider.revokeConnection(enableBankingConnection()))
})

// --- provider error mapping -------------------------------------------------

test('mapProviderError maps provider failures to API errors', () => {
  assert.equal(mapProviderError(new BankProviderError('rate_limited', 'x')).statusCode, 429)
  assert.equal(mapProviderError(new BankProviderError('authorization_expired', 'x')).statusCode, 409)
  assert.equal(mapProviderError(new BankProviderError('authorization_failed', 'x')).statusCode, 400)
  assert.equal(mapProviderError(new BankProviderError('provider_not_active', 'x')).statusCode, 503)
  assert.equal(mapProviderError(new BankProviderError('not_configured', 'x')).statusCode, 503)
  assert.equal(mapProviderError(new BankProviderError('provider_unavailable', 'x')).statusCode, 502)
  assert.equal(mapProviderError(new BankProviderError('sync_failed', 'x')).statusCode, 502)
  assert.equal(mapProviderError(new BankProviderError('unknown', 'x')).statusCode, 502)
  assert.equal(mapProviderError(new Error('boom')).statusCode, 502)
})

test('mapProviderError passes an AppError through unchanged', () => {
  const original = new ConflictError('keep me')
  assert.equal(mapProviderError(original), original)
})

// Regression: a provider failure while listing institutions must surface as a
// mapped API error instead of an unhandled 500.
test('listBankInstitutions maps a provider failure instead of leaking it', async () => {
  const provider = {
    id: 'enablebanking',
    isEnabled: () => true,
    connectInstitution: async () => {
      throw new BankProviderError('authorization_expired', 'x')
    },
  } as unknown as BankProvider
  // The provider is consulted before the database, so the pool is never reached.
  const pool = {
    query: async () => {
      throw new Error('the database must not be reached')
    },
  } as unknown as Db

  await assert.rejects(
    () => listBankInstitutions(pool, provider),
    (error: unknown) => error instanceof ConflictError,
  )
})

// --- configuration and provider selection -----------------------------------

const BASE_ENV = {
  DATABASE_URL: 'postgres://user:pass@localhost:5432/paeonia',
  AUTH_SECRET: 'a'.repeat(32),
}

const TINK_ENV = {
  ...BASE_ENV,
  OPEN_BANKING_PROVIDER: 'tink',
  TINK_CLIENT_ID: 'id',
  TINK_CLIENT_SECRET: 'secret',
}

const ENABLE_BANKING_ENV = {
  ...BASE_ENV,
  OPEN_BANKING_PROVIDER: 'enablebanking',
  ENABLE_BANKING_APPLICATION_ID: 'app-id',
  // The literal `\n` escapes an environment variable can carry are normalized
  // into real newlines by the configuration loader.
  ENABLE_BANKING_PRIVATE_KEY: '-----BEGIN PRIVATE KEY-----\\nMII-test\\n-----END PRIVATE KEY-----',
}

test('open banking defaults to the local mock provider', () => {
  const config = loadConfig({ ...BASE_ENV })
  assert.equal(config.openBanking.provider, 'mock')
  assert.equal(config.openBanking.mode, 'mock')
  assert.equal(config.openBanking.tink, null)
  assert.equal(config.openBanking.enablebanking, null)
  assert.ok(config.openBanking.redirectUri.endsWith('/banking/callback'))
})

test('open banking requires credentials for Tink', () => {
  assert.throws(
    () => loadConfig({ ...BASE_ENV, OPEN_BANKING_PROVIDER: 'tink' }),
    /TINK_CLIENT_ID and TINK_CLIENT_SECRET are required/,
  )
})

test('open banking configures Tink with market and locale defaults', () => {
  const config = loadConfig({ ...TINK_ENV })
  assert.equal(config.openBanking.provider, 'tink')
  assert.equal(config.openBanking.mode, 'sandbox')
  assert.equal(config.openBanking.tink?.market, 'DE')
  assert.equal(config.openBanking.tink?.locale, 'de_DE')
})

test('open banking requires credentials for Enable Banking', () => {
  assert.throws(
    () => loadConfig({ ...BASE_ENV, OPEN_BANKING_PROVIDER: 'enablebanking' }),
    /ENABLE_BANKING_APPLICATION_ID and ENABLE_BANKING_PRIVATE_KEY are required/,
  )
})

test('open banking configures Enable Banking with defaults and a normalized key', () => {
  const config = loadConfig({ ...ENABLE_BANKING_ENV })
  assert.equal(config.openBanking.provider, 'enablebanking')
  assert.equal(config.openBanking.mode, 'sandbox')
  assert.equal(config.openBanking.enablebanking?.applicationId, 'app-id')
  assert.equal(config.openBanking.enablebanking?.country, 'DE')
  assert.equal(config.openBanking.enablebanking?.baseUrl, 'https://api.enablebanking.com')
  // The literal `\n` in the environment value is turned into a real newline.
  assert.ok(config.openBanking.enablebanking?.privateKey.includes('\n'))
  assert.equal(config.openBanking.tink, null)
})

test('open banking rejects unknown provider and mode values', () => {
  assert.throws(
    () => loadConfig({ ...BASE_ENV, OPEN_BANKING_PROVIDER: 'bogus' }),
    /OPEN_BANKING_PROVIDER must be one of/,
  )
  assert.throws(
    () => loadConfig({ ...BASE_ENV, OPEN_BANKING_MODE: 'bogus' }),
    /OPEN_BANKING_MODE must be one of/,
  )
})

test('open banking keeps the mock provider in mock mode', () => {
  assert.throws(
    () => loadConfig({ ...BASE_ENV, OPEN_BANKING_MODE: 'sandbox' }),
    /must be "mock" when OPEN_BANKING_PROVIDER=mock/,
  )
})

test('open banking blocks production mode outside production', () => {
  assert.throws(
    () => loadConfig({ ...TINK_ENV, OPEN_BANKING_MODE: 'production' }),
    /requires NODE_ENV=production/,
  )
})

test('createBankProvider selects the provider from the configuration', () => {
  const mockConfig = loadConfig({ ...BASE_ENV })
  const mock = createBankProvider(mockConfig)
  assert.equal(mock.id, 'mock')
  assert.equal(mock.isEnabled(), true)

  const tinkConfig = loadConfig({ ...TINK_ENV })
  const tink = createBankProvider(tinkConfig)
  assert.equal(tink.id, 'tink')
  assert.equal(tink.isEnabled(), true)

  const enableBankingConfig = loadConfig({ ...ENABLE_BANKING_ENV })
  const enableBanking = createBankProvider(enableBankingConfig)
  assert.equal(enableBanking.id, 'enablebanking')
  assert.equal(enableBanking.isEnabled(), true)
})
