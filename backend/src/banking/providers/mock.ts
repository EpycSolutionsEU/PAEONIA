// Local mock open-banking provider.
//
// This provider runs entirely on the machine: it needs no network access and no
// provider account. Every piece of data is derived deterministically from the
// connection and account identifiers, so automated tests get reproducible
// results while a developer still sees realistic balances, bookings and
// balances that change from one day to the next. It also simulates the failure
// states the integration has to handle: a failed authorization, an expired
// consent and a synchronisation error.
import { createHash } from 'node:crypto'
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

export interface MockBankProviderOptions {
  // Base URL of the backend route that renders the simulated consent page.
  authorizeBaseUrl: string
}

interface AccountTemplate {
  key: string
  name: string
  type: AccountType
  currency: string
}

interface MockInstitution {
  externalId: string
  short: string
  name: string
  country: string
  logoUrl: string | null
  accounts: AccountTemplate[]
  // Failure behaviour simulated for this institution.
  behaviour: 'normal' | 'sync_failed' | 'expired'
}

// A fixed catalogue of German banks and account combinations. The catalogue is
// intentionally static so the connect flow and the tests are reproducible.
const INSTITUTIONS: MockInstitution[] = [
  {
    externalId: 'mock:sparkasse-koeln-bonn',
    short: 'spk',
    name: 'Sparkasse Köln-Bonn',
    country: 'DE',
    logoUrl: null,
    accounts: [
      { key: 'giro', name: 'Girokonto', type: 'checking', currency: 'EUR' },
      { key: 'spar', name: 'Sparkonto', type: 'savings', currency: 'EUR' },
    ],
    behaviour: 'normal',
  },
  {
    externalId: 'mock:deutsche-bank',
    short: 'db',
    name: 'Deutsche Bank',
    country: 'DE',
    logoUrl: null,
    accounts: [
      { key: 'giro', name: 'Girokonto', type: 'checking', currency: 'EUR' },
      { key: 'cc', name: 'Kreditkarte', type: 'credit', currency: 'EUR' },
    ],
    behaviour: 'normal',
  },
  {
    externalId: 'mock:comdirect',
    short: 'cdi',
    name: 'comdirect',
    country: 'DE',
    logoUrl: null,
    accounts: [
      { key: 'giro', name: 'Girokonto', type: 'checking', currency: 'EUR' },
      { key: 'tg', name: 'Tagesgeld PLUS', type: 'overnight', currency: 'EUR' },
      { key: 'depot', name: 'Wertpapierdepot', type: 'investment', currency: 'EUR' },
    ],
    behaviour: 'normal',
  },
  {
    externalId: 'mock:n26',
    short: 'n26',
    name: 'N26',
    country: 'DE',
    logoUrl: null,
    accounts: [
      { key: 'giro', name: 'Girokonto', type: 'checking', currency: 'EUR' },
      { key: 'space', name: 'Spaces', type: 'digital', currency: 'EUR' },
    ],
    behaviour: 'normal',
  },
  {
    externalId: 'mock:ing',
    short: 'ing',
    name: 'ING',
    country: 'DE',
    logoUrl: null,
    accounts: [
      { key: 'giro', name: 'Girokonto', type: 'checking', currency: 'EUR' },
      { key: 'extra', name: 'Extra-Konto', type: 'savings', currency: 'EUR' },
    ],
    behaviour: 'normal',
  },
  {
    externalId: 'mock:commerzbank-business',
    short: 'cb',
    name: 'Commerzbank',
    country: 'DE',
    logoUrl: null,
    accounts: [{ key: 'biz', name: 'Geschäftskonto', type: 'business', currency: 'EUR' }],
    behaviour: 'normal',
  },
  {
    externalId: 'mock:revolut',
    short: 'rev',
    name: 'Revolut',
    country: 'DE',
    logoUrl: null,
    accounts: [
      { key: 'main', name: 'Revolut Konto', type: 'digital', currency: 'EUR' },
      { key: 'crypto', name: 'Krypto', type: 'crypto', currency: 'EUR' },
    ],
    behaviour: 'normal',
  },
  {
    externalId: 'mock:trade-republic',
    short: 'tr',
    name: 'Trade Republic',
    country: 'DE',
    logoUrl: null,
    accounts: [
      { key: 'depot', name: 'Depot', type: 'investment', currency: 'EUR' },
      { key: 'crypto', name: 'Krypto', type: 'crypto', currency: 'EUR' },
    ],
    behaviour: 'normal',
  },
  {
    externalId: 'mock:test-fail-bank',
    short: 'fail',
    name: 'Testbank (Synchronisierung schlägt fehl)',
    country: 'DE',
    logoUrl: null,
    accounts: [{ key: 'giro', name: 'Girokonto', type: 'checking', currency: 'EUR' }],
    behaviour: 'sync_failed',
  },
  {
    externalId: 'mock:test-expired-bank',
    short: 'expired',
    name: 'Testbank (Zustimmung abgelaufen)',
    country: 'DE',
    logoUrl: null,
    accounts: [{ key: 'giro', name: 'Girokonto', type: 'checking', currency: 'EUR' }],
    behaviour: 'expired',
  },
]

const OWNER_NAME = 'Max Mustermann'
const TRANSACTION_DAYS = 120
const COUNTERPARTIES = [
  'REWE Markt',
  'Aldi Süd',
  'Deutsche Bahn',
  'Amazon.de',
  'Starbucks',
  'Vodafone',
  'Shell Tankstelle',
  'IKEA',
  'Spotify',
  'Apotheke',
]
const INCOME_SOURCES = ['Arbeitgeber GmbH', 'Finanzamt', 'Kunde Nord GmbH']

export class MockBankProvider implements BankProvider {
  readonly id = 'mock'
  private readonly authorizeBaseUrl: string

  constructor(options: MockBankProviderOptions) {
    this.authorizeBaseUrl = options.authorizeBaseUrl
  }

  isEnabled(): boolean {
    return true
  }

  async connectInstitution(): Promise<BankInstitution[]> {
    return INSTITUTIONS.map((institution) => ({
      externalId: institution.externalId,
      name: institution.name,
      country: institution.country,
      logoUrl: institution.logoUrl,
    }))
  }

  async createConnection(input: StartAuthorizationInput): Promise<StartAuthorizationResult> {
    const institution = findInstitution(input.institutionExternalId)
    const url = new URL(this.authorizeBaseUrl)
    url.searchParams.set('state', input.state)
    url.searchParams.set('institution', institution.externalId)
    url.searchParams.set('redirect_uri', input.redirectUri)
    return { authorizationUrl: url.toString(), externalConnectionId: null }
  }

  async completeAuthorization(input: CompleteAuthorizationInput): Promise<AuthorizationResult> {
    if (input.error) {
      throw new BankProviderError('authorization_failed', 'The authorization was not granted.')
    }
    if (!input.code) {
      throw new BankProviderError('authorization_failed', 'The authorization code is missing.')
    }
    // The authorization code carries the institution reference so later calls
    // can reproduce the institution-specific behaviour (including failures).
    const institution = resolveInstitution(readCodeInstitution(input.code))
    const externalConnectionId = `mockconn_${institution.short}_${digest(input.code).slice(0, 16)}`
    return {
      externalConnectionId,
      accessToken: `mock-access-${externalConnectionId}`,
      refreshToken: `mock-refresh-${externalConnectionId}`,
      expiresAt: addDays(new Date(), 90),
    }
  }

  async fetchAccounts(connection: ProviderConnection): Promise<ProviderAccount[]> {
    const institution = this.requireInstitution(connection)
    this.throwIfBroken(institution, 'accounts')
    return institution.accounts.map((template) => ({
      externalId: accountExternalId(institution.short, template.key),
      name: template.name,
      type: template.type,
      providerType: template.type.toUpperCase(),
      currency: template.currency,
      iban: ibanFor(`${institution.short}:${template.key}`),
      ownerName: OWNER_NAME,
    }))
  }

  async fetchBalances(
    connection: ProviderConnection,
    accountExternalId: string,
  ): Promise<ProviderBalance | null> {
    const institution = this.requireInstitution(connection)
    this.throwIfBroken(institution, 'balances')
    const template = findTemplate(institution, accountExternalId)
    if (!template) return null

    const transactions = this.generateTransactions(institution, template, null)
    const booked = round2(
      baseBalance(accountExternalId) + sumAmounts(transactions),
    )
    const available = round2(booked - Math.abs(baseBalance(accountExternalId) % 137) / 100)
    return {
      booked: booked.toFixed(2),
      available: available.toFixed(2),
      currency: template.currency,
    }
  }

  async fetchTransactions(
    connection: ProviderConnection,
    accountExternalId: string,
    options: FetchTransactionsOptions,
  ): Promise<ProviderTransaction[]> {
    const institution = this.requireInstitution(connection)
    this.throwIfBroken(institution, 'transactions')
    const template = findTemplate(institution, accountExternalId)
    if (!template) {
      throw new BankProviderError('sync_failed', 'The account is not known to the provider.')
    }
    return this.generateTransactions(institution, template, options.since)
  }

  async refreshConnection(connection: ProviderConnection): Promise<AuthorizationResult> {
    return {
      externalConnectionId: connection.externalConnectionId,
      accessToken: `mock-access-${connection.externalConnectionId}`,
      refreshToken: connection.refreshToken,
      expiresAt: addDays(new Date(), 90),
    }
  }

  async revokeConnection(_connection: ProviderConnection): Promise<void> {
    // Nothing to revoke locally; the orchestration layer removes the tokens.
  }

  async getConnectionStatus(connection: ProviderConnection): Promise<PublicConnectionStatus> {
    const institution = findInstitutionByShort(shortOf(connection.externalConnectionId))
    if (institution.behaviour === 'expired') return 'expired'
    return 'connected'
  }

  // --- internals ----------------------------------------------------------

  private requireInstitution(connection: ProviderConnection): MockInstitution {
    return findInstitutionByShort(shortOf(connection.externalConnectionId))
  }

  private throwIfBroken(institution: MockInstitution, phase: string): void {
    if (institution.behaviour === 'sync_failed') {
      throw new BankProviderError(
        'sync_failed',
        `The mock provider fails the ${phase} call for "${institution.name}".`,
      )
    }
  }

  // Generates stable transactions for an account: the same day always yields
  // the same bookings, so re-syncing only ever adds newly booked days.
  private generateTransactions(
    institution: MockInstitution,
    template: AccountTemplate,
    since: string | null,
  ): ProviderTransaction[] {
    const seed = `${institution.short}:${template.key}`
    const random = mulberry32(hashToInt(seed))
    const today = startOfUtcDay(new Date())
    const transactions: ProviderTransaction[] = []

    for (let offset = TRANSACTION_DAYS; offset >= 0; offset -= 1) {
      const day = new Date(today.getTime() - offset * 86_400_000)
      const bookedAt = toDateString(day)
      if (since !== null && bookedAt < since) continue

      // A deterministic, sparse pattern: most days have no booking.
      const draw = random()
      const daySeed = `${seed}:${bookedAt}`
      if (draw < 0.55) continue

      const isIncome = draw > 0.94
      if (isIncome) {
        const source = INCOME_SOURCES[hashToInt(daySeed) % INCOME_SOURCES.length] ?? 'Arbeitgeber'
        const amount = 1200 + (hashToInt(`${daySeed}:amt`) % 1800)
        transactions.push({
          externalId: `${template.key}-${bookedAt}-in`,
          accountExternalId: accountExternalId(institution.short, template.key),
          bookedAt,
          valueDate: bookedAt,
          amount: amount.toFixed(2),
          currency: template.currency,
          description: `Gehalt / Zahlungseingang ${source}`,
          counterparty: source,
          counterpartyAccount: ibanFor(`${daySeed}:sender`),
          status: 'BOOKED',
        })
        continue
      }

      const party = COUNTERPARTIES[hashToInt(`${daySeed}:cp`) % COUNTERPARTIES.length] ?? 'Händler'
      const amount = 4 + (hashToInt(`${daySeed}:oamt`) % 240) + (hashToInt(`${daySeed}:c`) % 100) / 100
      transactions.push({
        externalId: `${template.key}-${bookedAt}-out`,
        accountExternalId: accountExternalId(institution.short, template.key),
        bookedAt,
        valueDate: bookedAt,
        amount: (-amount).toFixed(2),
        currency: template.currency,
        description: `Kartenzahlung ${party}`,
        counterparty: party,
        counterpartyAccount: ibanFor(`${daySeed}:receiver`),
        status: 'BOOKED',
      })
    }

    return transactions
  }
}

// --- deterministic helpers --------------------------------------------------

function findInstitution(externalId: string | null): MockInstitution {
  const found = INSTITUTIONS.find((institution) => institution.externalId === externalId)
  if (!found) {
    throw new BankProviderError('authorization_failed', 'The institution is not offered by the provider.')
  }
  return found
}

function findInstitutionByShort(short: string | null): MockInstitution {
  const found = INSTITUTIONS.find((institution) => institution.short === short)
  if (!found) {
    throw new BankProviderError('authorization_failed', 'The institution is not offered by the provider.')
  }
  return found
}

// Resolves an institution reference that may be either the provider external id
// (as used by the simulated consent page) or the short code.
function resolveInstitution(reference: string | null): MockInstitution {
  const byExternalId = INSTITUTIONS.find((institution) => institution.externalId === reference)
  return byExternalId ?? findInstitutionByShort(reference)
}

function findTemplate(
  institution: MockInstitution,
  externalAccountId: string,
): AccountTemplate | undefined {
  return institution.accounts.find(
    (template) => accountExternalId(institution.short, template.key) === externalAccountId,
  )
}

function accountExternalId(short: string, key: string): string {
  return `mock-acc-${short}-${key}`
}

function shortOf(externalConnectionId: string): string | null {
  const parts = externalConnectionId.split('_')
  return parts.length >= 2 ? (parts[1] ?? null) : null
}

// The authorization code is `mockcode_<short>_<random>`; the short code lets
// `completeAuthorization` reproduce the institution-specific behaviour.
function readCodeInstitution(code: string): string | null {
  const parts = code.split('_')
  return parts.length >= 2 ? (parts[1] ?? null) : null
}

function digest(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

function hashToInt(value: string): number {
  return Number.parseInt(digest(value).slice(0, 8), 16)
}

function baseBalance(seed: string): number {
  return (hashToInt(`balance:${seed}`) % 480_000) / 100 + 50
}

function sumAmounts(transactions: ProviderTransaction[]): number {
  return transactions.reduce((total, entry) => total + Number(entry.amount), 0)
}

function round2(value: number): number {
  return Math.round(value * 100) / 100
}

function ibanFor(seed: string): string {
  // Deterministic, well-formed-looking German IBAN (DE + 2 check digits + 18).
  const digits = (hashToInt(seed) % 1_0000_0000).toString().padStart(8, '0')
  const more = (hashToInt(`${seed}:x`) % 1_0000_0000).toString().padStart(8, '0')
  const check = (hashToInt(`${seed}:c`) % 90 + 10).toString()
  return `DE${check}${digits}${more}`.slice(0, 22)
}

function startOfUtcDay(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
}

function toDateString(date: Date): string {
  return date.toISOString().slice(0, 10)
}

function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * 86_400_000)
}

// A small, seedable PRNG so the generated data is identical on every run.
function mulberry32(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296
  }
}

// Exposed for tests and the connect flow so the client can render the same
// institution list without a provider round trip.
export const MOCK_INSTITUTIONS = INSTITUTIONS.map((institution) => ({
  externalId: institution.externalId,
  name: institution.name,
  country: institution.country,
  logoUrl: institution.logoUrl,
}))
