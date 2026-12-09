// Open-banking domain types and the provider abstraction.
//
// The account architecture never talks to a concrete provider directly. Every
// integration implements the `BankProvider` interface, so a provider can be
// added or replaced without touching the connection, synchronisation or UI
// code. Provider-specific data shapes stay inside the provider implementation
// and are normalized into the types below.
import type { AccountType, OpenBankingMode, PublicConnectionStatus } from '../types.js'

// A bank / institution as offered by the provider for a market.
export interface BankInstitution {
  externalId: string
  name: string
  country: string | null
  logoUrl: string | null
}

// The provider-side handle of an authorized connection plus the (still
// encrypted) tokens that belong to it. Tokens only ever live in the database
// encrypted; they are decrypted just-in-time for a provider call.
export interface ProviderConnection {
  externalConnectionId: string
  accessToken: string | null
  refreshToken: string | null
  expiresAt: Date | null
}

// A financial account as reported by the provider, normalized to the PAEONIA
// account model.
export interface ProviderAccount {
  externalId: string
  name: string
  type: AccountType
  // The raw provider account type, kept for traceability and later refinement.
  providerType: string | null
  currency: string
  iban: string | null
  ownerName: string | null
  // Some providers return the balance inline with the account; when present the
  // orchestration layer uses it instead of a separate `fetchBalances` call.
  balance?: ProviderBalance | null
}

// The balance of a single provider account. `booked` is the settled balance,
// `available` is the amount the customer can actually spend right now.
export interface ProviderBalance {
  booked: string
  available: string | null
  currency: string
}

// A transaction as reported by the provider. Amounts are signed decimal
// strings: positive for incoming, negative for outgoing.
export interface ProviderTransaction {
  externalId: string
  accountExternalId: string
  // Calendar date of the booking (`YYYY-MM-DD`).
  bookedAt: string
  valueDate: string | null
  amount: string
  currency: string
  description: string | null
  counterparty: string | null
  counterpartyAccount: string | null
  status: string | null
}

export interface StartAuthorizationInput {
  // Stable id for the PAEONIA user; providers keep their own external user id.
  userId: string
  institutionExternalId: string | null
  redirectUri: string
  state: string
  codeChallenge: string | null
}

export interface StartAuthorizationResult {
  authorizationUrl: string
  // Providers that issue a connection handle up front can return it here.
  externalConnectionId: string | null
}

export interface CompleteAuthorizationInput {
  state: string
  code: string | null
  error: string | null
  codeVerifier: string | null
  redirectUri: string
  // The raw callback query parameters, so a provider can read its own extra
  // fields (for example Tink's `credentials_id`) without the orchestration
  // layer having to know provider-specific details.
  params: Record<string, string>
}

export interface AuthorizationResult {
  externalConnectionId: string
  accessToken: string
  refreshToken: string | null
  expiresAt: Date | null
}

export interface FetchTransactionsOptions {
  // Only return transactions booked on or after this date (`YYYY-MM-DD`).
  since: string | null
}

// The uniform provider interface. Every method throws `BankProviderError` on a
// provider-side failure so the orchestration layer can map it to a status.
export interface BankProvider {
  readonly id: string

  // Lists the institutions available for the configured market.
  connectInstitution(): Promise<BankInstitution[]>

  // Starts an authorization: returns the URL the user is redirected to.
  createConnection(input: StartAuthorizationInput): Promise<StartAuthorizationResult>

  // Completes an authorization after the user returned from the provider.
  completeAuthorization(input: CompleteAuthorizationInput): Promise<AuthorizationResult>

  fetchAccounts(connection: ProviderConnection): Promise<ProviderAccount[]>

  fetchBalances(
    connection: ProviderConnection,
    accountExternalId: string,
  ): Promise<ProviderBalance | null>

  fetchTransactions(
    connection: ProviderConnection,
    accountExternalId: string,
    options: FetchTransactionsOptions,
  ): Promise<ProviderTransaction[]>

  // Renews an expiring session; returns fresh tokens.
  refreshConnection(connection: ProviderConnection): Promise<AuthorizationResult>

  // Revokes the connection at the provider.
  revokeConnection(connection: ProviderConnection): Promise<void>

  // Reports whether a connection is still usable.
  getConnectionStatus(connection: ProviderConnection): Promise<PublicConnectionStatus>

  // Whether the provider is fully configured and usable. The mock provider is
  // always enabled; a real provider needs credentials.
  isEnabled(): boolean
}

// Raised by providers for a provider-side failure. Carries a machine-readable
// code so the orchestration layer can decide how to react (for example an
// expired authorization versus a rate limit).
export class BankProviderError extends Error {
  readonly code:
    | 'authorization_failed'
    | 'authorization_expired'
    | 'provider_not_active'
    | 'provider_unavailable'
    | 'rate_limited'
    | 'sync_failed'
    | 'not_configured'
    | 'unknown'

  constructor(code: BankProviderError['code'], message: string) {
    super(message)
    this.name = 'BankProviderError'
    this.code = code
  }
}

// The mode a provider runs in; used by implementations to switch endpoints.
export type BankingMode = OpenBankingMode
