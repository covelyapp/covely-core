-- PRAGMA foreign_keys = ON; -- This should be set on connection, not in migration

CREATE TABLE IF NOT EXISTS accounts (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  type TEXT NOT NULL,                 -- checking, savings, credit_card, loan, investment, property, cash
  classification TEXT NOT NULL,       -- asset, liability
  currency_code TEXT NOT NULL DEFAULT 'AUD',
  opening_balance_cents INTEGER NOT NULL DEFAULT 0,
  opening_balance_date TEXT,          -- YYYY-MM-DD
  institution_name TEXT,
  notes TEXT,
  is_archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL,                 -- income, expense, transfer
  parent_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
  color TEXT,
  icon TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS import_batches (
  id TEXT PRIMARY KEY,
  source_name TEXT NOT NULL,
  file_name TEXT NOT NULL,
  imported_at TEXT NOT NULL,
  row_count INTEGER NOT NULL DEFAULT 0,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  type TEXT NOT NULL,                 -- expense, income, transfer, adjustment
  status TEXT NOT NULL DEFAULT 'posted',
  amount_cents INTEGER NOT NULL,
  currency_code TEXT NOT NULL DEFAULT 'AUD',
  occurred_on TEXT NOT NULL,          -- YYYY-MM-DD
  description TEXT,
  merchant_name TEXT,
  notes TEXT,
  category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
  transfer_group_id TEXT,
  external_ref TEXT,
  import_batch_id TEXT REFERENCES import_batches(id) ON DELETE SET NULL,
  hash TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS net_worth_snapshots (
  id TEXT PRIMARY KEY,
  snapshot_date TEXT NOT NULL UNIQUE, -- YYYY-MM-DD
  assets_cents INTEGER NOT NULL,
  liabilities_cents INTEGER NOT NULL,
  net_worth_cents INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_accounts_archived
  ON accounts(is_archived);

CREATE INDEX IF NOT EXISTS idx_transactions_account_date
  ON transactions(account_id, occurred_on DESC);

CREATE INDEX IF NOT EXISTS idx_transactions_category
  ON transactions(category_id);

CREATE INDEX IF NOT EXISTS idx_transactions_import_batch
  ON transactions(import_batch_id);

CREATE INDEX IF NOT EXISTS idx_transactions_transfer_group
  ON transactions(transfer_group_id);

CREATE INDEX IF NOT EXISTS idx_transactions_hash
  ON transactions(hash);

CREATE INDEX IF NOT EXISTS idx_net_worth_snapshot_date
  ON net_worth_snapshots(snapshot_date DESC);
