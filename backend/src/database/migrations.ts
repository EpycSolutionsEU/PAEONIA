// Versioned, forward-only database migrations.
//
// Each migration has a stable numeric id and MUST NOT be edited after it has been
// applied in any shared environment. Add a new migration instead. Migrations run
// inside a transaction; PostgreSQL DDL is transactional.
export interface Migration {
  id: number
  name: string
  sql: string
}

export const migrations: Migration[] = [
  {
    id: 1,
    name: 'create_users_and_sessions',
    sql: `
      CREATE TABLE users (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        email TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        display_name TEXT,
        email_verified BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE sessions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        token_hash TEXT NOT NULL UNIQUE,
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX sessions_user_id_idx ON sessions (user_id);
    `,
  },
  {
    id: 2,
    name: 'create_accounts_and_transactions',
    sql: `
      CREATE TABLE accounts (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        type TEXT NOT NULL DEFAULT 'checking',
        currency TEXT NOT NULL DEFAULT 'EUR',
        opening_balance NUMERIC(14, 2) NOT NULL DEFAULT 0,
        archived BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT accounts_type_check
          CHECK (type IN ('checking', 'savings', 'cash', 'credit', 'investment', 'other'))
      );

      CREATE INDEX accounts_user_id_idx ON accounts (user_id);

      CREATE TABLE transactions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        booked_at DATE NOT NULL,
        amount NUMERIC(14, 2) NOT NULL,
        description TEXT,
        counterparty TEXT,
        category TEXT,
        import_hash TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT transactions_import_hash_unique UNIQUE (user_id, import_hash)
      );

      CREATE INDEX transactions_user_id_idx ON transactions (user_id);
      CREATE INDEX transactions_account_id_idx ON transactions (account_id);
      CREATE INDEX transactions_booked_at_idx ON transactions (booked_at);
    `,
  },
  {
    id: 3,
    name: 'add_authentication_security',
    sql: `
      ALTER TABLE users ADD COLUMN email_verified_at TIMESTAMPTZ;
      ALTER TABLE users ADD COLUMN password_changed_at TIMESTAMPTZ;

      ALTER TABLE sessions ADD COLUMN user_agent TEXT;
      ALTER TABLE sessions ADD COLUMN ip_address TEXT;
      ALTER TABLE sessions ADD COLUMN label TEXT;
      ALTER TABLE sessions ADD COLUMN last_seen_at TIMESTAMPTZ NOT NULL DEFAULT now();

      CREATE TABLE auth_tokens (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        type TEXT NOT NULL,
        token_hash TEXT NOT NULL UNIQUE,
        target TEXT,
        attempts INTEGER NOT NULL DEFAULT 0,
        expires_at TIMESTAMPTZ NOT NULL,
        consumed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT auth_tokens_type_check
          CHECK (type IN (
            'email_verification',
            'password_reset',
            'email_change',
            'two_factor_email',
            'two_factor_challenge'
          ))
      );

      CREATE INDEX auth_tokens_user_id_idx ON auth_tokens (user_id);
      CREATE INDEX auth_tokens_type_idx ON auth_tokens (type);

      CREATE TABLE two_factor_settings (
        user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        totp_secret TEXT,
        totp_enabled_at TIMESTAMPTZ,
        email_otp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
        preferred_method TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT two_factor_settings_method_check
          CHECK (preferred_method IS NULL OR preferred_method IN ('totp', 'email'))
      );

      CREATE TABLE two_factor_backup_codes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        code_hash TEXT NOT NULL,
        used_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX two_factor_backup_codes_user_id_idx ON two_factor_backup_codes (user_id);

      CREATE TABLE webauthn_credentials (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        credential_id TEXT NOT NULL UNIQUE,
        public_key BYTEA NOT NULL,
        counter BIGINT NOT NULL DEFAULT 0,
        transports TEXT,
        device_type TEXT,
        backed_up BOOLEAN NOT NULL DEFAULT FALSE,
        name TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        last_used_at TIMESTAMPTZ
      );

      CREATE INDEX webauthn_credentials_user_id_idx ON webauthn_credentials (user_id);

      CREATE TABLE webauthn_challenges (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        challenge TEXT NOT NULL,
        type TEXT NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT webauthn_challenges_type_check
          CHECK (type IN ('registration', 'authentication'))
      );

      CREATE INDEX webauthn_challenges_expires_at_idx ON webauthn_challenges (expires_at);

      CREATE TABLE auth_events (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        type TEXT NOT NULL,
        ip_address TEXT,
        user_agent TEXT,
        metadata JSONB,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX auth_events_user_id_idx ON auth_events (user_id);
      CREATE INDEX auth_events_created_at_idx ON auth_events (created_at);
    `,
  },
  {
    id: 4,
    name: 'create_access_control_and_federated_login',
    sql: `
      -- Accounts created through a federated provider do not have a usable
      -- password until one is set through the reset or change flow.
      ALTER TABLE users ADD COLUMN has_password BOOLEAN NOT NULL DEFAULT TRUE;

      -- Role-based access control. Roles bundle permissions; permissions are
      -- identified by a stable dotted key ("providers.write").
      CREATE TABLE roles (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        key TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        description TEXT,
        is_system BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE permissions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        key TEXT NOT NULL UNIQUE,
        description TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE TABLE role_permissions (
        role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
        permission_id UUID NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
        PRIMARY KEY (role_id, permission_id)
      );

      CREATE TABLE user_roles (
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
        granted_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        PRIMARY KEY (user_id, role_id)
      );

      CREATE INDEX user_roles_role_id_idx ON user_roles (role_id);

      INSERT INTO permissions (key, description) VALUES
        ('admin.access', 'Access the administration area.'),
        ('users.read', 'View user accounts and their role assignments.'),
        ('users.write', 'Grant and revoke roles for user accounts.'),
        ('roles.read', 'View roles and their permissions.'),
        ('roles.write', 'Create, modify and delete roles and their permission grants.'),
        ('providers.read', 'View configured authentication providers.'),
        ('providers.write', 'Create, modify and delete authentication providers.');

      INSERT INTO roles (key, name, description, is_system) VALUES
        ('admin', 'Administrator', 'Full access to every administrative capability.', TRUE),
        ('user', 'User', 'Standard account without administrative access.', TRUE);

      -- The administrator role holds every permission. New permissions added in
      -- later migrations MUST be granted to this role explicitly.
      INSERT INTO role_permissions (role_id, permission_id)
        SELECT r.id, p.id FROM roles r CROSS JOIN permissions p WHERE r.key = 'admin';

      -- Federated identity providers, managed from the administration area. The
      -- client secret is stored AES-256-GCM encrypted (see auth/crypto.ts).
      CREATE TABLE auth_providers (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        slug TEXT NOT NULL UNIQUE,
        display_name TEXT NOT NULL,
        kind TEXT NOT NULL,
        enabled BOOLEAN NOT NULL DEFAULT FALSE,
        client_id TEXT NOT NULL,
        client_secret TEXT NOT NULL,
        scopes TEXT NOT NULL,
        authorization_endpoint TEXT NOT NULL,
        token_endpoint TEXT NOT NULL,
        userinfo_endpoint TEXT,
        issuer TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT auth_providers_kind_check
          CHECK (kind IN ('google', 'github', 'microsoft', 'apple', 'oidc')),
        CONSTRAINT auth_providers_slug_check
          CHECK (slug ~ '^[a-z0-9]([a-z0-9-]{0,62}[a-z0-9])?$')
      );

      -- A link between a local user and an identity held by a provider.
      CREATE TABLE user_identities (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        provider_id UUID NOT NULL REFERENCES auth_providers(id) ON DELETE CASCADE,
        subject TEXT NOT NULL,
        email TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        last_login_at TIMESTAMPTZ,
        CONSTRAINT user_identities_provider_subject_unique UNIQUE (provider_id, subject)
      );

      CREATE INDEX user_identities_user_id_idx ON user_identities (user_id);
      CREATE INDEX user_identities_provider_id_idx ON user_identities (provider_id);

      -- Short-lived, single-use OAuth authorization requests (CSRF state and
      -- PKCE code verifier). Purged once expired or consumed.
      CREATE TABLE oauth_authorization_requests (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        state TEXT NOT NULL UNIQUE,
        provider_id UUID NOT NULL REFERENCES auth_providers(id) ON DELETE CASCADE,
        code_verifier TEXT NOT NULL,
        nonce TEXT NOT NULL,
        redirect_uri TEXT NOT NULL,
        link_user_id UUID REFERENCES users(id) ON DELETE CASCADE,
        expires_at TIMESTAMPTZ NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX oauth_authorization_requests_expires_at_idx
        ON oauth_authorization_requests (expires_at);
    `,
  },
  {
    id: 5,
    name: 'create_registration_profile_consent_and_cloud_preferences',
    sql: `
      -- Registration is a multi-step flow. The account identity is created with
      -- the first step; this column records when the guided registration was
      -- actually completed so an interrupted flow can be recognised.
      ALTER TABLE users ADD COLUMN registration_completed_at TIMESTAMPTZ;

      -- Personal profile (step 02). Kept separate from the account identity:
      -- the display name is a public alias on "users", while the master data of
      -- the person lives here. Every field is optional and editable later.
      CREATE TABLE user_profiles (
        user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        first_name TEXT,
        last_name TEXT,
        locale TEXT,
        country TEXT,
        currency TEXT,
        timezone TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      -- Consent records (step 05). The required consents store the moment of
      -- acceptance; the optional marketing consent is kept as a separate flag so
      -- it can never be mistaken for a mandatory agreement.
      CREATE TABLE user_consents (
        user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        terms_accepted_at TIMESTAMPTZ,
        privacy_accepted_at TIMESTAMPTZ,
        product_updates_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      -- Cloud preferences (step 04). PAEONIA has no synchronisation service yet,
      -- so this only stores the user's intent for a future release. It is NOT a
      -- statement that cloud synchronisation is active (see auth/profile.ts).
      CREATE TABLE user_cloud_preferences (
        user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        sync_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
        multi_device_sync BOOLEAN NOT NULL DEFAULT FALSE,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );
    `,
  },
  {
    id: 6,
    name: 'create_banking_and_extend_accounts_transactions',
    sql: `
      -- Bank institutions are cached from the active provider so the connect
      -- flow does not need a round trip on every request. Provider-specific
      -- identifiers are kept separate from the local primary key.
      CREATE TABLE bank_institutions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        provider TEXT NOT NULL,
        external_id TEXT NOT NULL,
        name TEXT NOT NULL,
        country TEXT,
        logo_url TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT bank_institutions_provider_external_unique UNIQUE (provider, external_id)
      );

      -- A connection between a PAEONIA user and one institution at a provider.
      -- Only the provider's connection handle and the (encrypted) tokens are
      -- stored; bank credentials never reach PAEONIA (see agents/SECURITY.md).
      CREATE TABLE bank_connections (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        provider TEXT NOT NULL,
        institution_id UUID REFERENCES bank_institutions(id) ON DELETE SET NULL,
        external_connection_id TEXT,
        status TEXT NOT NULL DEFAULT 'pending',
        access_token TEXT,
        refresh_token TEXT,
        token_expires_at TIMESTAMPTZ,
        last_synced_at TIMESTAMPTZ,
        last_sync_status TEXT,
        last_error TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT bank_connections_status_check
          CHECK (status IN ('pending', 'connected', 'expired', 'error', 'revoked'))
      );

      CREATE INDEX bank_connections_user_id_idx ON bank_connections (user_id);
      CREATE INDEX bank_connections_provider_idx ON bank_connections (provider);

      -- Accounts gain a source so local (manual) and externally synchronised
      -- accounts can be told apart. The balance stays derived from the opening
      -- balance plus the transactions; the fields below only carry the extra
      -- information a connected account brings.
      ALTER TABLE accounts DROP CONSTRAINT accounts_type_check;
      ALTER TABLE accounts ADD CONSTRAINT accounts_type_check
        CHECK (type IN (
          'checking', 'overnight', 'savings', 'credit', 'business', 'cash',
          'investment', 'crypto', 'digital', 'loan', 'other'
        ));

      ALTER TABLE accounts ADD COLUMN source TEXT NOT NULL DEFAULT 'manual';
      ALTER TABLE accounts ADD CONSTRAINT accounts_source_check
        CHECK (source IN ('manual', 'connected', 'imported'));
      ALTER TABLE accounts ADD COLUMN bank_connection_id UUID
        REFERENCES bank_connections(id) ON DELETE SET NULL;
      ALTER TABLE accounts ADD COLUMN external_account_id TEXT;
      ALTER TABLE accounts ADD COLUMN provider_type TEXT;
      ALTER TABLE accounts ADD COLUMN institution_name TEXT;
      ALTER TABLE accounts ADD COLUMN institution_logo_url TEXT;
      ALTER TABLE accounts ADD COLUMN iban TEXT;
      ALTER TABLE accounts ADD COLUMN owner_name TEXT;
      ALTER TABLE accounts ADD COLUMN description TEXT;
      ALTER TABLE accounts ADD COLUMN available_balance NUMERIC(14, 2);

      -- An external account is stable per connection, so the pair is unique.
      -- Local accounts have no external id and are unaffected by the index.
      CREATE UNIQUE INDEX accounts_connection_external_unique
        ON accounts (bank_connection_id, external_account_id)
        WHERE external_account_id IS NOT NULL;

      CREATE INDEX accounts_bank_connection_id_idx ON accounts (bank_connection_id);

      -- Transactions keep a stable external identifier so a repeated import
      -- can be de-duplicated without overwriting an existing booking.
      ALTER TABLE transactions ADD COLUMN source TEXT NOT NULL DEFAULT 'manual';
      ALTER TABLE transactions ADD CONSTRAINT transactions_source_check
        CHECK (source IN ('manual', 'connected', 'imported'));
      ALTER TABLE transactions ADD COLUMN external_transaction_id TEXT;
      ALTER TABLE transactions ADD COLUMN value_date DATE;
      ALTER TABLE transactions ADD COLUMN status TEXT;
      ALTER TABLE transactions ADD COLUMN currency TEXT;
      ALTER TABLE transactions ADD COLUMN counterparty_account TEXT;

      CREATE UNIQUE INDEX transactions_external_unique
        ON transactions (account_id, external_transaction_id)
        WHERE external_transaction_id IS NOT NULL;

      -- Balance snapshots per account, so a later analysis can follow how a
      -- balance developed instead of only seeing its current value.
      CREATE TABLE account_balances (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        booked NUMERIC(14, 2) NOT NULL,
        available NUMERIC(14, 2),
        currency TEXT NOT NULL,
        captured_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX account_balances_account_id_idx ON account_balances (account_id);

      -- Synchronisation state, kept one-to-one with a connection. It records
      -- when a connection was last synced, whether it succeeded and how many
      -- attempts failed in a row (used for backoff and rate-limit awareness).
      CREATE TABLE bank_sync_state (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        bank_connection_id UUID NOT NULL UNIQUE
          REFERENCES bank_connections(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        status TEXT NOT NULL DEFAULT 'idle',
        last_synced_at TIMESTAMPTZ,
        last_attempt_at TIMESTAMPTZ,
        last_error TEXT,
        consecutive_failures INTEGER NOT NULL DEFAULT 0,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT bank_sync_state_status_check
          CHECK (status IN ('idle', 'syncing', 'ok', 'error'))
      );

      -- Short-lived, single-use authorization requests. The state protects the
      -- redirect against CSRF; the optional PKCE verifier is used when the
      -- provider supports it.
      CREATE TABLE bank_auth_requests (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        state TEXT NOT NULL UNIQUE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        provider TEXT NOT NULL,
        bank_connection_id UUID NOT NULL
          REFERENCES bank_connections(id) ON DELETE CASCADE,
        institution_external_id TEXT,
        code_verifier TEXT,
        redirect_uri TEXT NOT NULL,
        expires_at TIMESTAMPTZ NOT NULL,
        consumed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX bank_auth_requests_expires_at_idx ON bank_auth_requests (expires_at);
    `,
  },
  {
    id: 7,
    name: 'create_agent_conversations',
    sql: `
      -- Conversations of the PAEONIA Financial Agent. They are kept strictly
      -- separate from financial data (see agents/PRIVACY.md): nothing here
      -- references an account or a booking, and deleting the account removes
      -- the conversations with it.
      CREATE TABLE agent_conversations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT,
        archived BOOLEAN NOT NULL DEFAULT FALSE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX agent_conversations_user_id_idx ON agent_conversations (user_id);

      -- One message of a conversation. The payload column carries the
      -- controlled, structured part of an assistant answer (metrics, a table,
      -- chart data); it is never arbitrary markup. A message may be incomplete
      -- when a model is missing or a request was aborted.
      CREATE TABLE agent_messages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        conversation_id UUID NOT NULL
          REFERENCES agent_conversations(id) ON DELETE CASCADE,
        role TEXT NOT NULL,
        content TEXT NOT NULL,
        payload JSONB,
        model TEXT,
        status TEXT NOT NULL DEFAULT 'complete',
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT agent_messages_role_check
          CHECK (role IN ('user', 'assistant', 'system')),
        CONSTRAINT agent_messages_status_check
          CHECK (status IN ('complete', 'error', 'aborted', 'pending'))
      );

      CREATE INDEX agent_messages_conversation_id_idx
        ON agent_messages (conversation_id);
    `,
  },
  {
    id: 8,
    name: 'create_import_runs',
    sql: `
      -- One record per CSV import attempt. It is a log of what happened — how
      -- many rows were booked, skipped as duplicates or rejected — and never
      -- carries the imported content itself. The account name is kept as a
      -- snapshot so the entry stays readable after the account is deleted.
      CREATE TABLE import_runs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        account_id UUID REFERENCES accounts(id) ON DELETE SET NULL,
        account_name TEXT,
        file_name TEXT,
        imported INTEGER NOT NULL DEFAULT 0,
        skipped INTEGER NOT NULL DEFAULT 0,
        failed INTEGER NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now()
      );

      CREATE INDEX import_runs_user_id_idx ON import_runs (user_id);
      CREATE INDEX import_runs_user_created_at_idx ON import_runs (user_id, created_at DESC);
    `,
  },
]
