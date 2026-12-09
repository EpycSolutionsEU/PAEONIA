// Tink open-banking provider.
//
// This is the production provider for the German market. It implements the
// `BankProvider` interface against the Tink API:
//
//   * Tink Link            https://link.tink.com/1.0/...  (user consent)
//   * OAuth token          https://api.tink.com/api/v1/oauth/token
//   * Providers            https://api.tink.com/api/v1/providers/{market}
//   * Account information  https://api.tink.com/data/v2/accounts
//   * Transactions         https://api.tink.com/data/v2/transactions
//
// Only the read-only account-information service (AIS) is used; no payment
// initiation is implemented. Tink requires enterprise credentials that are not
// part of this repository, so the provider reports itself as not enabled until
// `TINK_CLIENT_ID` and `TINK_CLIENT_SECRET` are configured. In sandbox mode the
// provider offers Tink's documented Demo Bank providers (see below) instead of
// the client-scoped bank list, so the flow stays usable without a provisioned
// app. See `docs/integrations/open-banking.md` for the activation steps.
//
// Everything that could only be verified against a live Tink account is marked
// with an `ACTIVATION:` note below and listed in the documentation.
import type { AccountType, PublicConnectionStatus } from '../../types.js'
import {
  BankProviderError,
  type AuthorizationResult,
  type BankInstitution,
  type BankProvider,
  type CompleteAuthorizationInput,
  type FetchTransactionsOptions,
  type ProviderAccount,
  type ProviderBalance,
  type ProviderConnection,
  type ProviderTransaction,
  type StartAuthorizationInput,
  type StartAuthorizationResult,
} from '../types.js'

const TINK_API_BASE = 'https://api.tink.com'
const TINK_LINK_BASE = 'https://link.tink.com'
const REQUEST_TIMEOUT_MS = 15_000
const TRANSACTION_PAGE_SIZE = 500
// Guard against a provider that never stops returning a next page.
const MAX_TRANSACTION_PAGES = 20

// The documented Tink Demo Bank providers, used to test the open-banking flow
// in sandbox without real bank credentials. Only providers that support account
// information (AIS) are listed; the `-pisonly` variant is payments-only and
// would fail the account check. Source:
// https://docs.tink.com/resources/console/test-providers
const DEMO_BANK_PROVIDERS: Record<string, readonly { externalId: string; name: string }[]> = {
  DE: [
    { externalId: 'de-demobank-password', name: 'Tink Demo Bank (Passwort)' },
    { externalId: 'de-demobank-open-banking-redirect', name: 'Tink Demo Bank (Open Banking Redirect)' },
    { externalId: 'de-demobank-open-banking-embedded-templates', name: 'Tink Demo Bank (Embedded)' },
  ],
}

// Builds the sandbox institution list for a market. The provider name is passed
// to Tink Link as `input_provider`, so the user lands directly on the Demo Bank.
function demoBankInstitutions(market: string): BankInstitution[] {
  const country = market.toUpperCase()
  const entries = DEMO_BANK_PROVIDERS[country]
  if (!entries) return []
  return entries.map((entry) => ({
    externalId: entry.externalId,
    name: entry.name,
    country,
    logoUrl: null,
  }))
}

export interface TinkBankProviderOptions {
  clientId: string
  clientSecret: string
  market: string
  locale: string
  // In sandbox mode Tink's client-scoped provider list is frequently empty (a
  // provisioned app may return no test banks) and the documented way to test
  // is the Tink Demo Bank. The provider therefore offers the documented Demo
  // Bank providers for the market instead of the client-scoped list.
  sandbox?: boolean
}

export class TinkBankProvider implements BankProvider {
  readonly id = 'tink'
  private readonly options: TinkBankProviderOptions
  private enabled: boolean

  constructor(options: TinkBankProviderOptions, enabled = true) {
    this.options = options
    this.enabled = enabled
  }

  isEnabled(): boolean {
    return this.enabled
  }

  async connectInstitution(): Promise<BankInstitution[]> {
    // Sandbox: offer the documented Demo Bank providers, which always exist in
    // Tink's test environment and cover the account-information flow without
    // real bank credentials. This is exactly what the Tink docs describe as the
    // Account Check sandbox scenario. See docs/integrations/open-banking.md.
    const demoBanks = this.options.sandbox ? demoBankInstitutions(this.options.market) : []
    if (demoBanks.length > 0) {
      return demoBanks
    }

    const response = await this.request(`/api/v1/providers/${encodeURIComponent(this.options.market)}`, {
      headers: { 'X-Tink-OAuth-Client-ID': this.options.clientId },
    })
    const body = await readJson(response, 'providers')
    const list = Array.isArray(body) ? body : Array.isArray(body.providers) ? body.providers : []
    return list
      .map((entry) => toInstitution(entry))
      .filter((institution): institution is BankInstitution => institution !== null)
  }

  async createConnection(input: StartAuthorizationInput): Promise<StartAuthorizationResult> {
    // Tink Link hosts the consent flow. The institution can be preselected so
    // the user lands directly on the bank's login. `state` is returned to the
    // callback and validated there (CSRF protection).
    const url = new URL('/1.0/transactions/connect-accounts', TINK_LINK_BASE)
    url.searchParams.set('client_id', this.options.clientId)
    url.searchParams.set('redirect_uri', input.redirectUri)
    url.searchParams.set('state', input.state)
    url.searchParams.set('market', this.options.market)
    url.searchParams.set('locale', this.options.locale)
    if (input.institutionExternalId) {
      url.searchParams.set('input_provider', input.institutionExternalId)
    }
    return { authorizationUrl: url.toString(), externalConnectionId: null }
  }

  async completeAuthorization(input: CompleteAuthorizationInput): Promise<AuthorizationResult> {
    if (input.error) {
      throw new BankProviderError(
        'authorization_failed',
        `The bank authorization failed (${input.error}).`,
      )
    }
    if (!input.code) {
      throw new BankProviderError('authorization_failed', 'The authorization code is missing.')
    }

    const form = new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: this.options.clientId,
      client_secret: this.options.clientSecret,
      code: input.code,
      redirect_uri: input.redirectUri,
    })
    const response = await this.request('/api/v1/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    })
    if (!response.ok) {
      throw new BankProviderError('authorization_failed', 'The authorization code was rejected.')
    }
    const token = await readJson(response, 'token')
    const accessToken = readString(token.access_token)
    if (!accessToken) {
      throw new BankProviderError('authorization_failed', 'The provider returned no access token.')
    }
    // `credentials_id` identifies the bank connection at Tink and is provided
    // on the callback. ACTIVATION: confirm the parameter name for the
    // transactions product against the current Tink Link reference.
    const credentialsId =
      readString(input.params.credentials_id) ?? readString(input.params.connection_id) ?? input.state
    return {
      externalConnectionId: credentialsId,
      accessToken,
      refreshToken: readString(token.refresh_token),
      expiresAt: expiresAtFrom(token.expires_in),
    }
  }

  async fetchAccounts(connection: ProviderConnection): Promise<ProviderAccount[]> {
    const response = await this.request('/data/v2/accounts', {
      headers: this.authorization(connection),
    })
    if (!response.ok) throw await this.mapError(response, 'accounts')
    const body = await readJson(response, 'accounts')
    const list = Array.isArray(body.accounts) ? body.accounts : []
    return list.map((entry) => toProviderAccount(entry)).filter((account) => account.externalId !== '')
  }

  async fetchBalances(
    connection: ProviderConnection,
    accountExternalId: string,
  ): Promise<ProviderBalance | null> {
    // Tink returns balances inside the account objects, so this reads the list
    // and picks the requested account. The orchestration layer prefers the
    // inline balance and therefore rarely calls this method.
    const accounts = await this.fetchAccounts(connection)
    const match = accounts.find((account) => account.externalId === accountExternalId)
    return match?.balance ?? null
  }

  async fetchTransactions(
    connection: ProviderConnection,
    accountExternalId: string,
    options: FetchTransactionsOptions,
  ): Promise<ProviderTransaction[]> {
    const transactions: ProviderTransaction[] = []
    let pageToken: string | null = null
    let pages = 0

    do {
      const url = new URL('/data/v2/transactions', TINK_API_BASE)
      url.searchParams.set('accountIdIn', accountExternalId)
      url.searchParams.set('pageSize', String(TRANSACTION_PAGE_SIZE))
      if (options.since) url.searchParams.set('bookedDateGte', options.since)
      if (pageToken) url.searchParams.set('pageToken', pageToken)

      const response = await this.request(`${url.pathname}${url.search}`, {
        headers: this.authorization(connection),
      })
      if (!response.ok) throw await this.mapError(response, 'transactions')
      const body = await readJson(response, 'transactions')
      const list = Array.isArray(body.transactions) ? body.transactions : []
      for (const entry of list) {
        const mapped = toProviderTransaction(entry)
        if (mapped) transactions.push(mapped)
      }
      pageToken = readString(body.nextPageToken)
      pages += 1
    } while (pageToken !== null && pages < MAX_TRANSACTION_PAGES)

    return transactions
  }

  async refreshConnection(connection: ProviderConnection): Promise<AuthorizationResult> {
    // Tink user access tokens are short-lived (about two hours) and are not
    // refreshed with a refresh token by default: a new authorization is needed.
    // If the token is still valid it is reused unchanged.
    if (connection.expiresAt !== null && connection.expiresAt.getTime() > Date.now()) {
      return {
        externalConnectionId: connection.externalConnectionId,
        accessToken: connection.accessToken ?? '',
        refreshToken: connection.refreshToken,
        expiresAt: connection.expiresAt,
      }
    }
    throw new BankProviderError(
      'authorization_expired',
      'The bank authorization has expired and must be renewed.',
    )
  }

  async revokeConnection(connection: ProviderConnection): Promise<void> {
    // ACTIVATION: Tink exposes an OAuth revoke endpoint; verify the exact path
    // and parameters against the current API reference before going live. A
    // failed revoke must not block removing the local connection, so errors are
    // swallowed here and handled by the caller.
    try {
      const form = new URLSearchParams({
        client_id: this.options.clientId,
        client_secret: this.options.clientSecret,
        token: connection.accessToken ?? '',
      })
      await this.request('/api/v1/oauth/revoke', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      })
    } catch {
      // Best effort: the local connection is removed regardless.
    }
  }

  async getConnectionStatus(connection: ProviderConnection): Promise<PublicConnectionStatus> {
    if (connection.expiresAt !== null && connection.expiresAt.getTime() <= Date.now()) {
      return 'expired'
    }
    return 'connected'
  }

  // --- internals ----------------------------------------------------------

  private authorization(connection: ProviderConnection): Record<string, string> {
    return { Authorization: `Bearer ${connection.accessToken ?? ''}` }
  }

  private async request(path: string, init: RequestInit = {}): Promise<Response> {
    if (!this.enabled) {
      throw new BankProviderError('not_configured', 'The Tink provider is not configured.')
    }
    try {
      return await fetch(`${TINK_API_BASE}${path}`, {
        ...init,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      })
    } catch {
      throw new BankProviderError('provider_unavailable', 'The provider could not be reached.')
    }
  }

  private async mapError(response: Response, phase: string): Promise<BankProviderError> {
    if (response.status === 401 || response.status === 403) {
      return new BankProviderError(
        'authorization_expired',
        'The bank authorization is no longer valid.',
      )
    }
    if (response.status === 429) {
      return new BankProviderError('rate_limited', 'The provider rate limit was reached.')
    }
    return new BankProviderError('sync_failed', `The provider rejected the ${phase} request.`)
  }
}

// Tink reports amounts as an `ExactNumber`: { unscaledValue, scale } where the
// value is `unscaledValue * 10^-scale`. It is normalized to a decimal string.
interface ExactNumber {
  unscaledValue?: unknown
  scale?: unknown
}

function exactToAmount(value: unknown): string {
  if (typeof value !== 'object' || value === null) return '0.00'
  const exact = value as ExactNumber
  if (typeof exact.unscaledValue !== 'string' && typeof exact.unscaledValue !== 'number') {
    return '0.00'
  }
  const scale = typeof exact.scale === 'number' ? exact.scale : 0
  const numeric = Number(exact.unscaledValue) / 10 ** scale
  return Number.isFinite(numeric) ? numeric.toFixed(2) : '0.00'
}

function mapAccountType(raw: unknown): AccountType {
  switch (typeof raw === 'string' ? raw.toUpperCase() : '') {
    case 'CHECKING':
      return 'checking'
    case 'SAVINGS':
      return 'savings'
    case 'CREDIT_CARD':
      return 'credit'
    case 'LOAN':
      return 'loan'
    case 'INVESTMENT':
      return 'investment'
    default:
      return 'other'
  }
}

function toInstitution(entry: unknown): BankInstitution | null {
  if (typeof entry !== 'object' || entry === null) return null
  const record = entry as Record<string, unknown>
  const externalId =
    readString(record.financialInstitutionId) ?? readString(record.id) ?? readString(record.name)
  const name = readString(record.displayName) ?? readString(record.name)
  if (!externalId || !name) return null
  return {
    externalId,
    name,
    country: readString(record.market) ?? readString(record.countryCode),
    logoUrl: readString(record.image) ?? readString(record.logoUrl),
  }
}

function toProviderAccount(entry: unknown): ProviderAccount {
  const record = asRecord(entry)
  const identifiers = asRecord(record.identifiers)
  const iban = asRecord(identifiers.iban)
  const holders = Array.isArray(record.holders) ? record.holders : []
  const holder = asRecord(holders[0])
  const balance = toProviderBalance(record)

  return {
    externalId: readString(record.id) ?? '',
    name: readString(record.name) ?? readString(record.displayName) ?? 'Konto',
    type: mapAccountType(record.type),
    providerType: readString(record.type),
    currency: balance?.currency ?? 'EUR',
    iban: readString(iban.iban),
    ownerName: readString(holder.name),
    balance,
  }
}

function toProviderBalance(record: Record<string, unknown>): ProviderBalance | null {
  const balances = asRecord(record.balances)
  const booked = asRecord(balances.booked)
  const available = asRecord(balances.available)
  const bookedString = exactToAmount(booked)
  const currency = readString(booked.currencyCode) ?? readString(available.currencyCode)
  if (!currency) return null
  return {
    booked: bookedString,
    available: Object.keys(available).length > 0 ? exactToAmount(available) : null,
    currency,
  }
}

function toProviderTransaction(entry: unknown): ProviderTransaction | null {
  const record = asRecord(entry)
  const accountExternalId = readString(record.accountId)
  const bookedRaw =
    readString(record.bookedDateTime) ??
    readString(record.transactionDateTime) ??
    readString(record.valueDateTime)
  if (!accountExternalId || !bookedRaw) return null

  const amount = asRecord(record.amount)
  const descriptions = asRecord(record.descriptions)
  const detailed = asRecord(descriptions.detailed)
  const counterparties = asRecord(record.counterparties)
  const payee = asRecord(counterparties.payee)

  return {
    externalId:
      readString(record.externalTransactionId) ?? readString(record.id) ?? `${accountExternalId}:${bookedRaw}:${exactToAmount(amount)}`,
    accountExternalId,
    bookedAt: toDateOnly(bookedRaw),
    valueDate: readString(record.valueDateTime) ? toDateOnly(readString(record.valueDateTime) as string) : null,
    amount: exactToAmount(amount),
    currency: readString(amount.currencyCode) ?? 'EUR',
    description: readString(detailed.unstructured) ?? readString(descriptions.original),
    counterparty: readString(payee.name),
    counterpartyAccount: null,
    status: readString(record.status),
  }
}

// --- small parsing helpers --------------------------------------------------

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
}

function readString(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

async function readJson(response: Response, what: string): Promise<Record<string, unknown>> {
  try {
    const value = (await response.json()) as unknown
    return asRecord(value)
  } catch {
    throw new BankProviderError('sync_failed', `The provider returned an unreadable ${what} response.`)
  }
}

function expiresAtFrom(expiresIn: unknown): Date | null {
  const seconds = typeof expiresIn === 'number' ? expiresIn : Number(expiresIn)
  if (!Number.isFinite(seconds) || seconds <= 0) return null
  return new Date(Date.now() + seconds * 1000)
}

function toDateOnly(iso: string): string {
  return iso.slice(0, 10)
}
