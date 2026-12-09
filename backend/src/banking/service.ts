// Open-banking orchestration.
//
// This module owns the connection lifecycle and the synchronisation. It is the
// only place that knows about the database tables behind the banking model; the
// providers only speak the `BankProvider` interface and never touch the
// database. Provider tokens are stored encrypted and are decrypted just in time
// for a provider call (see auth/crypto.ts and agents/SECURITY.md).
import { createHash, randomBytes } from 'node:crypto'
import type { Config } from '../config.js'
import { withTransaction, type Db } from '../common/db.js'
import { AppError, ConflictError, NotFoundError, TooManyRequestsError, ValidationError } from '../common/errors.js'
import { decryptSecret, encryptSecret } from '../auth/crypto.js'
import {
  toPublicBankConnection,
  toPublicBankInstitution,
  type BankConnectionRow,
  type BankInstitutionRow,
} from '../common/serialize.js'
import type {
  PublicBankConnection,
  PublicBankInstitution,
  PublicBankingOverview,
  PublicSyncResult,
} from '../types.js'
import {
  BankProviderError,
  type BankInstitution,
  type BankProvider,
  type ProviderAccount,
  type ProviderBalance,
  type ProviderConnection,
  type ProviderTransaction,
} from './types.js'

// Encrypted columns never leave this module in plain form; they are decrypted
// just before a provider call.
interface ConnectionInternalRow {
  id: string
  user_id: string
  provider: string
  institution_id: string | null
  external_connection_id: string | null
  status: string
  access_token: string | null
  refresh_token: string | null
  token_expires_at: Date | null
  last_synced_at: Date | null
}

interface AuthRequestRow {
  id: string
  user_id: string
  bank_connection_id: string
  code_verifier: string | null
  redirect_uri: string
}

const CONNECTION_SELECT = `
  SELECT c.id, c.provider, c.institution_id,
         i.external_id AS institution_external_id,
         i.name AS institution_name,
         i.country AS institution_country,
         i.logo_url AS institution_logo_url,
         c.status, c.last_synced_at, c.last_sync_status, c.last_error,
         s.consecutive_failures,
         (SELECT COUNT(*)::text FROM accounts a WHERE a.bank_connection_id = c.id) AS account_count,
         c.created_at, c.updated_at
    FROM bank_connections c
    LEFT JOIN bank_institutions i ON i.id = c.institution_id
    LEFT JOIN bank_sync_state s ON s.bank_connection_id = c.id
`

const CONNECTION_INTERNAL_SELECT = `
  SELECT id, user_id, provider, institution_id, external_connection_id, status,
         access_token, refresh_token, token_expires_at, last_synced_at
    FROM bank_connections
`

// How far back a re-sync reaches beyond the last successful run. Banks book
// transactions late, so a small overlap catches them; the external-id
// de-duplication guarantees the overlap never creates duplicates.
const SYNC_OVERLAP_DAYS = 7

// --- institutions -----------------------------------------------------------

// Lists the institutions offered by the provider and caches them locally so the
// connect flow has stable local ids and does not need a provider round trip on
// every request.
export async function listBankInstitutions(
  pool: Db,
  provider: BankProvider,
): Promise<PublicBankInstitution[]> {
  let institutions: BankInstitution[]
  try {
    institutions = await provider.connectInstitution()
  } catch (error) {
    throw mapProviderError(error)
  }
  const rows: BankInstitutionRow[] = []

  for (const institution of institutions) {
    const result = await pool.query<BankInstitutionRow>(
      `INSERT INTO bank_institutions (provider, external_id, name, country, logo_url)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (provider, external_id) DO UPDATE
         SET name = EXCLUDED.name,
             country = EXCLUDED.country,
             logo_url = EXCLUDED.logo_url,
             updated_at = now()
       RETURNING id, provider, external_id, name, country, logo_url`,
      [provider.id, institution.externalId, institution.name, institution.country, institution.logoUrl],
    )
    const row = result.rows[0]
    if (row) rows.push(row)
  }

  return rows.map(toPublicBankInstitution)
}

// --- connections ------------------------------------------------------------

export async function listBankConnections(pool: Db, userId: string): Promise<PublicBankConnection[]> {
  const result = await pool.query<BankConnectionRow>(
    `${CONNECTION_SELECT} WHERE c.user_id = $1 ORDER BY c.created_at ASC`,
    [userId],
  )
  return result.rows.map(toPublicBankConnection)
}

export async function getBankConnection(
  pool: Db,
  userId: string,
  connectionId: string,
): Promise<PublicBankConnection | null> {
  const result = await pool.query<BankConnectionRow>(
    `${CONNECTION_SELECT} WHERE c.user_id = $1 AND c.id = $2`,
    [userId, connectionId],
  )
  const row = result.rows[0]
  return row ? toPublicBankConnection(row) : null
}

export async function requireBankConnection(
  pool: Db,
  userId: string,
  connectionId: string,
): Promise<PublicBankConnection> {
  const connection = await getBankConnection(pool, userId, connectionId)
  if (!connection) {
    throw new NotFoundError('The bank connection was not found.')
  }
  return connection
}

export async function getBankingOverview(
  pool: Db,
  config: Config,
  provider: BankProvider,
  userId: string,
): Promise<PublicBankingOverview> {
  return {
    provider: provider.id,
    mode: config.openBanking.mode,
    enabled: provider.isEnabled(),
    connections: await listBankConnections(pool, userId),
  }
}

// Starts a bank authorization: the connection row, its sync state and the
// single-use authorization request (carrying the CSRF state and the optional
// PKCE verifier) are created together, then the provider is asked for the URL
// the user has to visit.
export async function createBankConnection(
  pool: Db,
  config: Config,
  provider: BankProvider,
  userId: string,
  institutionId: string,
): Promise<{ connection: PublicBankConnection; authorizationUrl: string }> {
  const institutionResult = await pool.query<BankInstitutionRow>(
    `SELECT id, provider, external_id, name, country, logo_url
       FROM bank_institutions
      WHERE id = $1 AND provider = $2`,
    [institutionId, provider.id],
  )
  const institution = institutionResult.rows[0]
  if (!institution) {
    throw new NotFoundError('The selected institution is not available.')
  }

  const state = randomBytes(24).toString('base64url')
  const codeVerifier = randomBytes(32).toString('base64url')
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url')
  const redirectUri = config.openBanking.redirectUri
  const expiresAt = new Date(Date.now() + config.tokenTtl.oauthStateMinutes * 60_000)

  const connectionId = await withTransaction(pool, async (client) => {
    const inserted = await client.query<{ id: string }>(
      `INSERT INTO bank_connections (user_id, provider, institution_id, status)
       VALUES ($1, $2, $3, 'pending')
       RETURNING id`,
      [userId, provider.id, institution.id],
    )
    const id = inserted.rows[0]?.id
    if (!id) {
      throw new Error('Bank connection insert returned no row.')
    }
    await client.query(
      `INSERT INTO bank_sync_state (bank_connection_id, user_id) VALUES ($1, $2)`,
      [id, userId],
    )
    await client.query(
      `INSERT INTO bank_auth_requests
         (state, user_id, provider, bank_connection_id, institution_external_id,
          code_verifier, redirect_uri, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [state, userId, provider.id, id, institution.external_id, codeVerifier, redirectUri, expiresAt],
    )
    return id
  })

  try {
    const started = await provider.createConnection({
      userId,
      institutionExternalId: institution.external_id,
      redirectUri,
      state,
      codeChallenge,
    })
    const connection = await requireBankConnection(pool, userId, connectionId)
    return { connection, authorizationUrl: started.authorizationUrl }
  } catch (error) {
    // The provider refused to start the flow; remove the half-created connection
    // so no dangling "pending" row is left behind.
    await pool.query('DELETE FROM bank_connections WHERE id = $1', [connectionId])
    throw mapProviderError(error)
  }
}

// Re-starts the authorization for an existing connection, for example after the
// bank consent expired. The connection keeps its id, so its accounts and all
// previously imported bookings stay intact; only a fresh consent is requested.
export async function reauthorizeBankConnection(
  pool: Db,
  config: Config,
  provider: BankProvider,
  userId: string,
  connectionId: string,
): Promise<{ connection: PublicBankConnection; authorizationUrl: string }> {
  const connection = await loadConnectionInternal(pool, userId, connectionId)
  if (connection.status === 'revoked') {
    throw new ConflictError('The bank connection was revoked and can no longer be renewed.')
  }

  const institutionResult = await pool.query<{ external_id: string }>(
    `SELECT i.external_id
       FROM bank_connections c
       JOIN bank_institutions i ON i.id = c.institution_id
      WHERE c.id = $1 AND c.user_id = $2`,
    [connectionId, userId],
  )
  const institutionExternalId = institutionResult.rows[0]?.external_id
  if (!institutionExternalId) {
    throw new NotFoundError('The institution for this connection is no longer available.')
  }

  const state = randomBytes(24).toString('base64url')
  const codeVerifier = randomBytes(32).toString('base64url')
  const codeChallenge = createHash('sha256').update(codeVerifier).digest('base64url')
  const redirectUri = config.openBanking.redirectUri
  const expiresAt = new Date(Date.now() + config.tokenTtl.oauthStateMinutes * 60_000)

  await pool.query(
    `INSERT INTO bank_auth_requests
       (state, user_id, provider, bank_connection_id, institution_external_id,
        code_verifier, redirect_uri, expires_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [state, userId, provider.id, connectionId, institutionExternalId, codeVerifier, redirectUri, expiresAt],
  )

  // The status is intentionally left untouched: if the user abandons the
  // renewal, the connection keeps its previous (expired/error) state instead of
  // pretending a fresh authorization is in progress.
  try {
    const started = await provider.createConnection({
      userId,
      institutionExternalId,
      redirectUri,
      state,
      codeChallenge,
    })
    const fresh = await requireBankConnection(pool, userId, connectionId)
    return { connection: fresh, authorizationUrl: started.authorizationUrl }
  } catch (error) {
    throw mapProviderError(error)
  }
}

// Completes an authorization after the user returned from the provider. The
// `state` is validated against the stored request; only then is the code
// exchanged and the tokens stored encrypted.
export async function completeBankAuthorization(
  pool: Db,
  config: Config,
  provider: BankProvider,
  params: Record<string, string>,
): Promise<{ connectionId: string; userId: string }> {
  const state = params.state
  if (!state) {
    throw new ValidationError('The bank authorization state is missing.')
  }
  const authRequest = await loadAuthRequest(pool, state)
  const connection = await loadConnectionInternal(pool, authRequest.user_id, authRequest.bank_connection_id)

  try {
    const result = await provider.completeAuthorization({
      state,
      code: params.code ?? null,
      error: params.error ?? null,
      codeVerifier: authRequest.code_verifier,
      redirectUri: authRequest.redirect_uri,
      params,
    })
    await pool.query(
      `UPDATE bank_connections
          SET external_connection_id = $2,
              access_token = $3,
              refresh_token = $4,
              token_expires_at = $5,
              status = 'connected',
              last_error = NULL,
              updated_at = now()
        WHERE id = $1`,
      [
        connection.id,
        result.externalConnectionId,
        encryptSecret(result.accessToken, config.authSecret),
        result.refreshToken ? encryptSecret(result.refreshToken, config.authSecret) : null,
        result.expiresAt,
      ],
    )
  } catch (error) {
    await markConnectionFailure(pool, connection.id, error)
    throw mapProviderError(error)
  } finally {
    await pool.query('UPDATE bank_auth_requests SET consumed_at = now() WHERE id = $1', [authRequest.id])
  }

  return { connectionId: connection.id, userId: authRequest.user_id }
}

// --- synchronisation --------------------------------------------------------

// Imports the accounts, their balances and their bookings of a connection.
// Nothing is ever overwritten: accounts are upserted on their external id and
// transactions are inserted with `ON CONFLICT DO NOTHING`.
export async function syncBankConnection(
  pool: Db,
  config: Config,
  provider: BankProvider,
  userId: string,
  connectionId: string,
): Promise<PublicSyncResult> {
  const connection = await loadConnectionInternal(pool, userId, connectionId)
  if (connection.status === 'revoked') {
    throw new ConflictError('The bank connection was revoked and can no longer be synchronised.')
  }

  await pool.query(
    `UPDATE bank_sync_state
        SET status = 'syncing', last_attempt_at = now(), updated_at = now()
      WHERE bank_connection_id = $1`,
    [connectionId],
  )

  const providerConnection = toProviderConnection(config, connection)

  try {
    const status = await provider.getConnectionStatus(providerConnection)
    if (status === 'expired') {
      throw new BankProviderError('authorization_expired', 'The bank authorization has expired.')
    }

    const accounts = await provider.fetchAccounts(providerConnection)
    const since = connection.last_synced_at
      ? toDateString(new Date(connection.last_synced_at.getTime() - SYNC_OVERLAP_DAYS * 86_400_000))
      : null

    let accountsImported = 0
    let accountsUpdated = 0
    let transactionsImported = 0
    let transactionsSkipped = 0

    for (const account of accounts) {
      if (account.externalId.length === 0) continue

      const upserted = await upsertExternalAccount(pool, userId, connection, account)
      if (upserted.inserted) accountsImported += 1
      else accountsUpdated += 1

      const transactions = await provider.fetchTransactions(providerConnection, account.externalId, {
        since,
      })
      const inserted = await insertExternalTransactions(pool, userId, upserted.id, transactions)
      transactionsImported += inserted.imported
      transactionsSkipped += inserted.skipped

      const balance =
        account.balance ?? (await provider.fetchBalances(providerConnection, account.externalId))
      if (balance) {
        await applyProviderBalance(pool, upserted.id, balance)
      }
    }

    await pool.query(
      `UPDATE bank_sync_state
          SET status = 'ok', last_synced_at = now(), last_error = NULL,
              consecutive_failures = 0, updated_at = now()
        WHERE bank_connection_id = $1`,
      [connectionId],
    )
    await pool.query(
      `UPDATE bank_connections
          SET status = 'connected', last_synced_at = now(), last_sync_status = 'ok',
              last_error = NULL, updated_at = now()
        WHERE id = $1`,
      [connectionId],
    )

    const fresh = await requireBankConnection(pool, userId, connectionId)
    return {
      connection: fresh,
      accountsImported,
      accountsUpdated,
      transactionsImported,
      transactionsSkipped,
    }
  } catch (error) {
    await markConnectionFailure(pool, connectionId, error)
    throw mapProviderError(error)
  }
}

// Revokes a connection at the provider and clears the locally stored tokens.
// The imported accounts and bookings are kept, so the history is not lost.
export async function revokeBankConnection(
  pool: Db,
  config: Config,
  provider: BankProvider,
  userId: string,
  connectionId: string,
): Promise<void> {
  const connection = await loadConnectionInternal(pool, userId, connectionId)

  // Revoking is best effort: a provider that is unreachable must not block
  // removing the local connection.
  try {
    await provider.revokeConnection(toProviderConnection(config, connection))
  } catch {
    // Intentionally ignored; the local tokens are removed regardless.
  }

  await pool.query(
    `UPDATE bank_connections
        SET status = 'revoked', access_token = NULL, refresh_token = NULL,
            token_expires_at = NULL, last_sync_status = NULL, last_error = NULL,
            updated_at = now()
      WHERE id = $1`,
    [connectionId],
  )
  await pool.query(
    `UPDATE bank_sync_state SET status = 'idle', updated_at = now() WHERE bank_connection_id = $1`,
    [connectionId],
  )
}

// --- internal helpers -------------------------------------------------------

function toProviderConnection(config: Config, row: ConnectionInternalRow): ProviderConnection {
  return {
    externalConnectionId: row.external_connection_id ?? row.id,
    accessToken: row.access_token ? decryptSecret(row.access_token, config.authSecret) : null,
    refreshToken: row.refresh_token ? decryptSecret(row.refresh_token, config.authSecret) : null,
    expiresAt: row.token_expires_at,
  }
}

async function loadAuthRequest(pool: Db, state: string): Promise<AuthRequestRow> {
  const result = await pool.query<AuthRequestRow & { expires_at: Date; consumed_at: Date | null }>(
    `SELECT id, user_id, bank_connection_id, code_verifier, redirect_uri, expires_at, consumed_at
       FROM bank_auth_requests
      WHERE state = $1`,
    [state],
  )
  const row = result.rows[0]
  if (!row || row.consumed_at !== null || row.expires_at.getTime() <= Date.now()) {
    throw new ValidationError('The bank authorization request is invalid or has expired.')
  }
  return row
}

async function loadConnectionInternal(
  pool: Db,
  userId: string,
  connectionId: string,
): Promise<ConnectionInternalRow> {
  const result = await pool.query<ConnectionInternalRow>(
    `${CONNECTION_INTERNAL_SELECT} WHERE id = $1 AND user_id = $2`,
    [connectionId, userId],
  )
  const row = result.rows[0]
  if (!row) {
    throw new NotFoundError('The bank connection was not found.')
  }
  return row
}

// Upserts a provider account. The pair (connection, external account id) is the
// stable key; a manual account has no external id and is never touched.
async function upsertExternalAccount(
  pool: Db,
  userId: string,
  connection: ConnectionInternalRow,
  account: ProviderAccount,
): Promise<{ id: string; inserted: boolean }> {
  const institution = await institutionLabel(pool, connection.institution_id)

  const result = await pool.query<{ id: string; inserted: boolean }>(
    `INSERT INTO accounts
       (user_id, name, type, currency, opening_balance, source, bank_connection_id,
        external_account_id, provider_type, institution_name, institution_logo_url, iban, owner_name)
     VALUES ($1, $2, $3, $4, 0, 'connected', $5, $6, $7, $8, $9, $10, $11)
     ON CONFLICT (bank_connection_id, external_account_id) WHERE external_account_id IS NOT NULL
     DO UPDATE SET
       name = EXCLUDED.name,
       type = EXCLUDED.type,
       currency = EXCLUDED.currency,
       provider_type = EXCLUDED.provider_type,
       institution_name = EXCLUDED.institution_name,
       institution_logo_url = EXCLUDED.institution_logo_url,
       iban = EXCLUDED.iban,
       owner_name = EXCLUDED.owner_name,
       updated_at = now()
     RETURNING id, (xmax = 0) AS inserted`,
    [
      userId,
      account.name,
      account.type,
      account.currency,
      connection.id,
      account.externalId,
      account.providerType,
      institution.name,
      institution.logoUrl,
      account.iban,
      account.ownerName,
    ],
  )
  const row = result.rows[0]
  if (!row) {
    throw new Error('Account upsert returned no row.')
  }
  return { id: row.id, inserted: row.inserted }
}

async function institutionLabel(
  pool: Db,
  institutionId: string | null,
): Promise<{ name: string | null; logoUrl: string | null }> {
  if (!institutionId) return { name: null, logoUrl: null }
  const result = await pool.query<{ name: string; logo_url: string | null }>(
    'SELECT name, logo_url FROM bank_institutions WHERE id = $1',
    [institutionId],
  )
  const row = result.rows[0]
  return { name: row?.name ?? null, logoUrl: row?.logo_url ?? null }
}

// Inserts bookings, skipping any that were imported before. The external id is
// the deduplication key; when a provider reports none, a deterministic hash of
// the booking is used instead so the deduplication still holds.
async function insertExternalTransactions(
  pool: Db,
  userId: string,
  accountId: string,
  transactions: readonly ProviderTransaction[],
): Promise<{ imported: number; skipped: number }> {
  let imported = 0
  let skipped = 0

  for (const transaction of transactions) {
    const externalId = transaction.externalId.trim() || fallbackExternalId(accountId, transaction)
    const result = await pool.query<{ id: string }>(
      `INSERT INTO transactions
         (user_id, account_id, booked_at, value_date, amount, currency, description,
          counterparty, counterparty_account, status, source, external_transaction_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'connected', $11)
       ON CONFLICT (account_id, external_transaction_id) WHERE external_transaction_id IS NOT NULL
       DO NOTHING
       RETURNING id`,
      [
        userId,
        accountId,
        transaction.bookedAt,
        transaction.valueDate,
        transaction.amount,
        transaction.currency,
        transaction.description,
        transaction.counterparty,
        transaction.counterpartyAccount,
        transaction.status,
        externalId,
      ],
    )
    if (result.rowCount && result.rowCount > 0) imported += 1
    else skipped += 1
  }

  return { imported, skipped }
}

// Keeps the derived balance equal to the bank's booked balance. The opening
// balance is used as an offset so `opening_balance + SUM(bookings)` reproduces
// the reported balance exactly; `available_balance` carries the spendable amount
// separately. A snapshot is kept for later analysis.
async function applyProviderBalance(pool: Db, accountId: string, balance: ProviderBalance): Promise<void> {
  await pool.query(
    `UPDATE accounts a
        SET available_balance = $2,
            currency = $4,
            opening_balance = $3 - COALESCE(
              (SELECT SUM(t.amount) FROM transactions t WHERE t.account_id = a.id), 0
            ),
            updated_at = now()
      WHERE a.id = $1`,
    [accountId, balance.available, balance.booked, balance.currency],
  )
  await pool.query(
    `INSERT INTO account_balances (account_id, booked, available, currency)
     VALUES ($1, $2, $3, $4)`,
    [accountId, balance.booked, balance.available, balance.currency],
  )
}

async function markConnectionFailure(pool: Db, connectionId: string, error: unknown): Promise<void> {
  const code = error instanceof BankProviderError ? error.code : 'unknown'
  const message = syncErrorMessage(code)
  const needsRenewal = code === 'authorization_expired' || code === 'authorization_failed'

  await pool.query(
    `UPDATE bank_sync_state
        SET status = 'error', last_error = $2, last_attempt_at = now(),
            consecutive_failures = consecutive_failures + 1, updated_at = now()
      WHERE bank_connection_id = $1`,
    [connectionId, message],
  )
  await pool.query(
    `UPDATE bank_connections
        SET status = $2, last_sync_status = 'error', last_error = $3, updated_at = now()
      WHERE id = $1`,
    [connectionId, needsRenewal ? 'expired' : 'error', message],
  )
}

// Maps a provider failure to a curated, non-sensitive message. Provider error
// text is never stored or returned verbatim.
function syncErrorMessage(code: BankProviderError['code'] | 'unknown'): string {
  switch (code) {
    case 'authorization_expired':
      return 'The bank authorization has expired. Please renew the connection.'
    case 'authorization_failed':
      return 'The bank authorization was not granted.'
    case 'provider_not_active':
      return 'The bank provider application is not active yet.'
    case 'rate_limited':
      return 'The bank provider rate limit was reached. Please try again later.'
    case 'provider_unavailable':
      return 'The bank provider could not be reached.'
    case 'not_configured':
      return 'The bank provider is not configured.'
    default:
      return 'The synchronisation failed.'
  }
}

// Translates a provider failure into an API error.
export function mapProviderError(error: unknown): AppError {
  if (error instanceof AppError) {
    return error
  }
  if (error instanceof BankProviderError) {
    switch (error.code) {
      case 'rate_limited':
        return new TooManyRequestsError(
          'The bank provider rate limit was reached. Please try again later.',
          60,
        )
      case 'authorization_expired':
        return new ConflictError('The bank authorization has expired. Please renew the connection.')
      case 'authorization_failed':
        return new ValidationError('The bank authorization was not granted.')
      case 'provider_not_active':
        return new AppError(
          503,
          'provider_not_active',
          'The bank provider application is not active yet.',
        )
      case 'not_configured':
        return new AppError(503, 'provider_not_configured', 'The bank provider is not configured.')
      case 'provider_unavailable':
        return new AppError(502, 'provider_unavailable', 'The bank provider could not be reached.')
      default:
        return new AppError(502, 'sync_failed', 'The synchronisation failed.')
    }
  }
  return new AppError(502, 'provider_error', 'The bank provider reported an error.')
}

// A deterministic fallback key for a booking whose provider reported no external
// id, so the (account, external id) de-duplication still holds.
function fallbackExternalId(accountId: string, transaction: ProviderTransaction): string {
  const parts = [
    accountId,
    transaction.bookedAt,
    transaction.amount,
    transaction.description ?? '',
    transaction.counterparty ?? '',
  ]
  return `derived:${createHash('sha256').update(parts.join('\u0000')).digest('hex')}`
}

function toDateString(value: Date): string {
  return value.toISOString().slice(0, 10)
}
