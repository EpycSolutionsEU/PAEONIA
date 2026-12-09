# Open Banking Integration

> **Status:** Living document
> **Scope:** PAEONIA project
> **Source:** PAEONIA project documentation

## 1. Purpose

This document describes PAEONIA's Open Banking / PSD2 integration: how real bank
accounts are connected, how the data is imported, how the same integration is
developed and tested locally, and what is still required to enable a productive
provider. It records the current, factual state of the implementation.

The integration provides **read-only access** (an Account Information Service,
AIS). No payment initiation (PIS) is implemented.

## 2. Architecture

The account architecture never talks to a concrete open-banking provider
directly. Everything outside the provider implementations depends only on the
`BankProvider` interface (`backend/src/banking/types.ts`).

| Component | Responsibility |
| --- | --- |
| `BankProvider` | The uniform provider interface (see section 2.1). |
| `providers/mock.ts` | Fully local provider; deterministic test data, no network. |
| `providers/tink.ts` | Tink provider for the German market (sandbox and production). |
| `providers/enablebanking.ts` | Enable Banking provider: self-service, JWT (RS256) auth, session-based consent. |
| `registry.ts` | Selects the active provider from the configuration. It is the **only** place that knows concrete providers. |
| `service.ts` | Orchestration: connection lifecycle, synchronisation, de-duplication. The only module that knows the banking database tables. |
| `routes.ts` | HTTP endpoints for the connection flow and the provider callback. |

Adding a new provider means adding one implementation and one branch in
`registry.ts`; nothing else in the account, synchronisation or UI code changes.

### 2.1 Provider interface

```
connectInstitution()   -> list of institutions offered for the configured market
createConnection()     -> authorization URL (and an optional connection handle)
completeAuthorization()-> tokens for a completed authorization
fetchAccounts()        -> normalized accounts
fetchBalances()        -> booked + available balance of one account
fetchTransactions()    -> normalized, signed bookings
refreshConnection()    -> refreshed tokens
revokeConnection()     -> revoke at the provider
getConnectionStatus()  -> connected | expired | ...
isEnabled()            -> whether the provider is usable
```

Provider-specific data shapes stay inside the provider and are normalized into
`ProviderAccount`, `ProviderBalance` and `ProviderTransaction`.

### 2.2 Operating modes

There are three modes, selected through the central configuration
(`OPEN_BANKING_MODE`):

| Mode | Provider | Network | Use |
| --- | --- | --- | --- |
| `mock` | `mock` | none | Local development and automated tests. No credentials. |
| `sandbox` | `tink` or `enablebanking` | yes (the provider's test environment) | End-to-end test of the real provider flow with test banks. |
| `production` | `tink` or `enablebanking` | yes (live banks) | Real bank accounts. Requires `NODE_ENV=production`. |

`mock` is the default, so the application is fully usable on localhost without
any external account. The mode is independent from the provider: the
configuration loader rejects `OPEN_BANKING_PROVIDER=mock` with a non-`mock`
mode, and rejects `production` outside `NODE_ENV=production`.

## 3. Provider selection

The provider is interchangeable. The first provider was chosen from the actual
availability for the German market, not from a single hard-wired vendor.

| Provider | German coverage | Sandbox | localhost redirect | Contract / access | Notes |
| --- | --- | --- | --- | --- | --- |
| **finAPI** | very high (Berlin Group XS2A, ~all DE banks) | yes (`sandbox.finapi.io`) | via redirect URI on the Access API | Client credentials required; finAPI's own PSD2 licence can be used, otherwise a bank registration plus QWAC/QSEAL certificates are needed | Strongest raw DE coverage; the integration is a custom REST client. Testing with real bank accounts requires the KYC process. |
| **Tink** | high | yes (Console sandbox + "Test Open banking redirect" test provider) | sandbox: yes; production: registered **HTTPS** only | Console app with client id/secret. **Real bank accounts require an Enterprise agreement** (contact sales + Know-Your-Business); there is **no self-service path**. | Ready-made Tink Link consent flow, OAuth token endpoint, account/transaction API. Sandbox returns **test data only**. |
| **GoCardless Bank Account Data** | high | yes | yes | — | **Excluded:** new self-service registration was disabled, so a new integration cannot be onboarded reliably. |
| **Enable Banking** | high (many DE banks) | yes (ASPSP sandboxes with documented DE test credentials) | sandbox: yes; production: whitelisted redirect | **Real accounts are self-service:** register a production app and activate it in **restricted mode by linking your own accounts** — no contract required, also for individual non-commercial use. | JWT (RS256, app private key) auth; ASPSPs / authorisation / sessions / balances / transactions API. |

### 3.1 Which provider can actually deliver real bank data

This is the decisive criterion and it was under-weighted in the first version of
this document:

- **Tink** offers **no self-service access to real bank accounts**. A production
  app is created and provisioned by Tink only after an Enterprise agreement and
  the Know-Your-Business process, and the sandbox environment returns test data
  only. Tink can therefore reproduce the flow end to end on localhost, but it
  cannot connect a user's real accounts without contracting Tink.
- **finAPI** can connect real accounts, but doing so requires the KYC process
  and a commercial order; it can use finAPI's own PSD2 licence instead of your
  own.
- **Enable Banking** is the only one of the three where a private developer can
  connect **their own real bank accounts** without a contract: a production app
  is activated in **restricted mode by linking your own accounts**, and it then
  returns only the accounts you linked.

### 3.2 Decision

**Tink** is the first real provider, and the **local mock provider** is the
default for development and tests.

Reasons for Tink:

- Tink Link provides a ready-made, hosted consent flow, so PAEONIA does not have
  to render bank logins.
- The Tink Link sandbox redirect flow explicitly supports a local web server on
  the redirect URI, which makes localhost testing of the real flow possible.
- The test provider ("Test Open banking redirect") offers exactly the account
  types PAEONIA models: `CHECKING_ACCOUNTS, SAVINGS_ACCOUNTS, CREDIT_CARDS,
  LOANS, INVESTMENTS`.
- Sandbox access only needs a Tink Console app (client id + secret); a PSD2
  licence is not required to start.

Caveat: Tink reproduces the flow locally but, per section 3.1, cannot connect
real bank accounts without an Enterprise agreement. For real data before a
contract, **Enable Banking**'s restricted mode is the self-service option; it
slots into the same `BankProvider` interface.

Reasons against a single hard-wired vendor: German coverage, pricing and access
conditions change. finAPI currently has the broadest direct bank coverage and
remains the most likely second provider; it slots into the same interface.

> Exact pricing, contract terms and current bank coverage MUST be confirmed with
> each provider before onboarding. They are deliberately not hard-coded here.

## 4. Configuration

All settings are server-side. The full list with defaults is in
[`.env.example`](../../.env.example).

| Variable | Default | Meaning |
| --- | --- | --- |
| `OPEN_BANKING_PROVIDER` | `mock` | `mock`, `tink` or `enablebanking`. |
| `OPEN_BANKING_MODE` | `mock` (tink/enablebanking: `sandbox`) | `mock`, `sandbox` or `production`. |
| `TINK_CLIENT_ID` | – | Required when `OPEN_BANKING_PROVIDER=tink`. |
| `TINK_CLIENT_SECRET` | – | Required when `OPEN_BANKING_PROVIDER=tink`. |
| `TINK_MARKET` | `DE` | Market used by the consent flow. |
| `TINK_LOCALE` | `de_DE` | Locale used by the consent flow. |
| `ENABLE_BANKING_APPLICATION_ID` | – | Required when `OPEN_BANKING_PROVIDER=enablebanking`; the JWT `kid`. |
| `ENABLE_BANKING_PRIVATE_KEY` | – | Required when `OPEN_BANKING_PROVIDER=enablebanking`; PEM RSA key (literal `\n` accepted). |
| `ENABLE_BANKING_COUNTRY` | `DE` | Country used to list ASPSPs and start a consent. |
| `ENABLE_BANKING_BASE_URL` | `https://api.enablebanking.com` | API base URL (override for a proxy or test environment). |

The callback URI is derived from `API_ORIGIN`: `${API_ORIGIN}/banking/callback`
(see section 7). It always points at the backend, never at the frontend.

## 5. Local development (mock mode)

The default configuration works on localhost with no external account:

```
OPEN_BANKING_PROVIDER=mock
OPEN_BANKING_MODE=mock
```

The mock provider:

- offers a static catalogue of German banks and account combinations
  (including `overnight`, `business`, `digital`, `crypto` and `investment`
  accounts);
- derives every account, balance and booking deterministically from the
  identifiers, so results are reproducible across runs and days;
- simulates the failure states the integration must handle:
  - the institution **"Testbank (Synchronisierung schlägt fehl)"** fails the
    account/transaction sync with a `sync_failed` error;
  - the institution **"Testbank (Zustimmung abgelaufen)"** reports an expired
    consent, so the "renew connection" path can be exercised;
  - the consent page offers both **"Zugriff erlauben"** and **"Abbrechen"**, so
    a successful and a cancelled authorization can be tested.

The simulated consent page is served by the backend at
`/banking/mock/authorize` and is only mounted while the mock provider is active.

The mock provider is fully covered by unit tests
(`backend/test/banking.test.ts`), including authorization, balances,
transactions, expiry and the failure states.

## 6. Sandbox mode (Tink)

1. Create a Tink Console account and a **sandbox app**. Sandbox apps have all
   Tink products and the test providers available by default, and they use test
   credentials and test data only. (A **production app** connects to live banks
   only and is created and provisioned by Tink after the Know-Your-Business
   process; the app type cannot be changed once the app exists.)
2. Copy the app's credentials from **App settings -> API client** into `.env`:

   ```
   OPEN_BANKING_PROVIDER=tink
   OPEN_BANKING_MODE=sandbox
   TINK_CLIENT_ID=...
   TINK_CLIENT_SECRET=...
   ```

   `client_id` is shown in the **API client** tab; a `client_secret` does not
   exist by default and must be created explicitly (**Create new client
   secret**), and is shown only once.
3. Register the callback URI of section 7 as an allowed redirect URI in the
   Tink Console app.
4. Start PAEONIA, open **Accounts -> Konto hinzufügen -> Bankkonto verbinden**
   and pick a Tink Demo Bank.

In sandbox mode PAEONIA offers Tink's documented **Demo Bank** providers
directly, instead of the client-scoped provider list. A freshly created app
frequently has no provisioned banks, which previously produced an empty list.
The provider is passed to Tink Link as `input_provider`, so the user lands
directly on the Demo Bank login. Only account-information providers are listed:
the payments-only variant is intentionally excluded because it cannot complete
an account-information authorization.

| Demo Bank provider (`input_provider`) | Purpose |
| --- | --- |
| `de-demobank-password` | Demo Bank login with the Demo Bank credentials. |
| `de-demobank-open-banking-redirect` | Full Open Banking redirect flow. |
| `de-demobank-open-banking-embedded-templates` | Embedded flow templates. |

The Demo Bank credentials are shown in the Tink Console under **Demo Bank**.
Source: <https://docs.tink.com/resources/console/test-providers>.

### 6.1 Troubleshooting: the institution list is empty

In sandbox mode PAEONIA shows the Demo Bank providers regardless of the app's
client-scoped list, so an empty list no longer occurs there. The following still
applies outside sandbox mode, for example for a production app that returns no
banks. If **Accounts -> Konto hinzufügen -> Bankkonto verbinden** shows no
banks, the credentials can still be valid — the app may not be a provisioned
**sandbox app**. Check the client-scoped provider list directly:

```
curl "https://api.tink.com/api/v1/providers/DE" \
  -H "X-Tink-OAuth-Client-ID: <TINK_CLIENT_ID>"
```

- `{"providers":[...]}` → the app is provisioned; the banks are returned.
- `{"providers":[]}` → the app returns no banks. The same request **without**
  the `X-Tink-OAuth-Client-ID` header returns Tink's full, public bank
  catalogue, so an empty client-scoped list is a per-app configuration gap, not
  a connectivity problem.

The most common cause is an app of type **production**: those only connect to
live banks and are provisioned by Tink after contracting, so they return no
providers until then. Because the app type cannot be changed, create a
**sandbox app** instead:

1. In the Tink Console app switcher, choose **Create app** and select the
   **sandbox** type (on a fresh account this is **Create your first sandbox
   app**).
2. Copy the new app's `client_id` and a freshly created `client_secret` from
   **App settings -> API client**.
3. Update `.env`, restart the backend and reload the connect flow.

For a production app that is already provisioned, also make sure the market and
the required client scopes are enabled under
**App settings -> API client -> All available client scopes**.

PAEONIA requests the **client-scoped** provider list on purpose: only banks the
app can actually connect to are shown. It never falls back to the public
all-banks list, which would offer connections the app cannot complete.

## 7. Authorization flow and localhost redirects

The flow is a standard redirect-based OAuth-style flow:

1. The user picks an institution. `POST /banking/connections` creates a
   `pending` connection, its sync state and a single-use authorization request,
   and returns the provider's authorization URL.
2. The browser is sent to the provider (Tink Link, or the mock consent page).
   The URL carries `state` (CSRF) and `redirect_uri`. A PKCE `code_verifier` /
   `code_challenge` (S256) is generated and stored server-side; providers that
   do not use PKCE simply ignore it.
3. After authorization, the provider redirects the browser to
   `http://localhost:3001/banking/callback` (default) with `state` and `code`
   (or `error`).
4. The backend validates `state` against the stored, unconsumed, unexpired
   request, exchanges the code for tokens and stores them **encrypted**.
5. The connection is assigned to the signed-in PAEONIA account, an initial
   sync runs, and the browser is redirected into the SPA at
   `/accounts?banking=connected|sync_failed|cancelled|error`.

**localhost redirect:** Tink Link explicitly supports a local web server on the
redirect URI, so the real flow can be tested on localhost. Register
`http://localhost:3001/banking/callback` as an allowed redirect URI in the Tink
Console app. Enable Banking requires the redirect URL to be registered in its
Control Panel first; an unregistered URL is rejected with
`REDIRECT_URI_NOT_ALLOWED`.

**Production constraint:** for live bank connections some ASPSPs validate the
redirect URI's domain against the CN of the eIDAS certificate, so a publicly
reachable **HTTPS** callback is required in production. Localhost is therefore a
development-only convenience; it is never a way around the provider's
requirements. No insecure workaround (e.g. a public tunnel that bypasses the
registered redirect URI) is implemented.

## 8. Data model

The model keeps locally managed accounts and externally synchronised accounts
cleanly separated.

| Table | Purpose |
| --- | --- |
| `bank_institutions` | Institutions offered by a provider, cached locally. `UNIQUE (provider, external_id)`. |
| `bank_connections` | A connection of one PAEONIA account to one institution. `status` ∈ `pending`, `connected`, `expired`, `error`, `revoked`. Tokens are stored **encrypted**. |
| `accounts` | Financial accounts. `source` ∈ `manual`, `connected`, `imported`. Connected accounts carry `bank_connection_id`, `external_account_id`, `provider_type`, `institution_name`, IBAN and owner. |
| `account_balances` | Balance snapshots (`booked`, `available`, `currency`). |
| `transactions` | Bookings. Connected bookings carry `external_transaction_id` plus `value_date`, `status`, `currency`, `counterparty_account`. |
| `bank_sync_state` | Per-connection sync status, last success, failure count. |

Relationships:

- One PAEONIA account can own **many** bank connections.
- One connection can provide **many** financial accounts.
- A financial account can exist **without** a connection (manual accounts).
- Duplicate accounts are prevented by the partial unique index
  `accounts_connection_external_unique` on `(bank_connection_id,
  external_account_id)`.

Migrations are forward-only and versioned (`backend/src/database/migrations.ts`).

## 9. Synchronization and de-duplication

`syncBankConnection` imports accounts, balances and bookings idempotently:

- **Accounts** are upserted on `(bank_connection_id, external_account_id)`.
  Manual accounts (no external id) are never touched.
- **Transactions** are inserted `ON CONFLICT DO NOTHING` on
  `(account_id, external_transaction_id)`. The provider's stable external id is
  the deduplication key; when a provider reports none, a deterministic SHA-256
  hash of the booking is used instead (`derived:...`).
- Already imported bookings are **never overwritten**. A re-sync only adds new
  bookings.
- Re-syncs reach back a small overlap window (7 days) to catch late bookings;
  the external-id de-duplication guarantees the overlap creates no duplicates.
- **Balances**: the account's booked balance is reproduced exactly as
  `opening_balance + SUM(bookings)`; the spendable amount is stored separately
  in `available_balance`, and every sync keeps a snapshot in `account_balances`.

Failures are recorded in `bank_sync_state` and `bank_connections`
(`last_error`, `consecutive_failures`). An expired or failed authorization sets
the connection status to `expired`, surfaced in the UI as "renew connection".
Rate limits and provider outages map to dedicated API errors (see section 11).
Provider error text is never stored or returned verbatim.

## 10. Security

- No bank passwords or bank credentials are stored, processed in the frontend,
  or logged. The bank login happens exclusively at the provider (Tink Link, the
  Enable Banking consent page, or the mock consent page).
- Provider secrets (`TINK_CLIENT_SECRET`) are server-side only. No secret is ever
  placed in a `VITE_*` value or shipped in the frontend bundle.
- Enable Banking's RSA private key is server-side only; every provider request
  carries a short-lived JWT signed with it, and the key is never sent to the
  frontend.
- Access and refresh tokens are stored **encrypted at rest** with AES-256-GCM
  (`encryptSecret`, keyed by `AUTH_SECRET`) and are decrypted just in time for a
  provider call.
- Every connection endpoint is authenticated and scoped to the signed-in user;
  a connection of another user is not reachable (`NotFoundError`).
- `state` is single-use, time-bound and validated server-side; a PKCE
  `code_verifier` is stored server-side and never sent to the frontend.
- The mock consent page rejects any `redirect_uri` that is not exactly the
  configured callback, so it cannot be used as an open redirect.
- Connections can be revoked at any time; revocation clears the local tokens
  immediately and keeps the imported history.
- Sensitive values never appear in logs or error responses.

## 11. API endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/banking/overview` | Provider, mode, enabled flag and the user's connections. |
| `GET` | `/banking/institutions` | Institutions offered by the active provider. |
| `POST` | `/banking/connections` | Start a connection (`{ institutionId }`). Returns the authorization URL. |
| `GET` | `/banking/connections/:id` | One connection of the user. |
| `POST` | `/banking/connections/:id/sync` | Synchronise accounts, balances and bookings. |
| `POST` | `/banking/connections/:id/reauthorize` | Renew an expired/failed consent, keeping the connection and its data. |
| `DELETE` | `/banking/connections/:id` | Revoke a connection and clear its tokens. |
| `GET` | `/banking/callback` | Provider callback; redirects into the SPA (not JSON). |
| `GET` | `/banking/mock/authorize` | Simulated consent page (mock provider only). |

Provider failures map to: `429` (rate limit), `409` (expired authorization),
`400` (authorization not granted), `503` (provider not configured) and `502`
(provider unavailable / sync failed).

## 12. What is still required for production

The technical integration is complete and testable on localhost. Going live is a
configuration task for the chosen provider and requires no code change.

### 12.1 Tink

To enable live bank connections with Tink:

1. **Tink credentials** – an Enterprise agreement with a client id and secret
   (and permanent-users enabled for token refresh without re-authentication).
2. **Registered redirect URI** – a publicly reachable HTTPS callback registered
   in the Tink Console app (some banks validate it against the eIDAS
   certificate).
3. **eIDAS certificates / bank registration** – where the bank requires its own
   TPP registration in addition to Tink's, or a QWAC/QSEAL certificate.
4. **Regulatory** – a supervisory licence or the use of Tink's licence under
   contract for the AIS service, plus the privacy documentation for handling
   account data.
5. **`OPEN_BANKING_MODE=production`** with `NODE_ENV=production`.

### 12.2 Enable Banking (self-service)

Enable Banking is the self-service path for real accounts: a production
application is activated in **restricted mode by linking your own accounts**,
without a commercial contract, and then returns only the linked accounts.

1. **Production application** – create it in the Control Panel and activate it
   by linking accounts (restricted mode).
2. **Credentials** – copy the application id and download the generated RSA
   private key (`ENABLE_BANKING_APPLICATION_ID`, `ENABLE_BANKING_PRIVATE_KEY`).
3. **Registered redirect URL** – register `${API_ORIGIN}/banking/callback` in the
   Control Panel.
4. **`OPEN_BANKING_MODE=production`** with `NODE_ENV=production`.

Connecting arbitrary third-party customers (rather than your own accounts)
requires a commercial agreement and is out of scope here.

Items verified against the live provider during onboarding are marked with
`ACTIVATION:` comments in the provider implementations: for Tink the exact
`credentials_id` callback parameter name and the revoke endpoint, for Enable
Banking the stability of the ASPSP name used as the external id.

## 13. References

- Tink – Open banking, redirect URIs and the test provider:
  <https://docs.tink.com/resources/open-banking>,
  <https://docs.tink.com/resources/open-banking/redirect-uris-for-open-banking-authentication>,
  <https://docs.tink.com/resources/aggregation/test-open-banking-redirect>
- Tink – Console test providers (Demo Bank):
  <https://docs.tink.com/resources/console/test-providers>
- Tink – connecting to banks with Tink Link:
  <https://docs.tink.com/entries/articles/connect-tink-link>
- Enable Banking – Control Panel and API (base `https://api.enablebanking.com`,
  JWT RS256 authentication): <https://enablebanking.com>
- finAPI – Access API and XS2A sandbox:
  <https://documentation.finapi.io/access/registering-with-an-aspsp-to-gain-tpp-api-access>,
  <https://documentation.finapi.io/xs2a/01-getting-started>
