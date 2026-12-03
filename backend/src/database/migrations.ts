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
]
