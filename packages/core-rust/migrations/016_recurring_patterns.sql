-- Add tables for recurring transaction detection and management

CREATE TABLE IF NOT EXISTS recurring_patterns (
  id TEXT PRIMARY KEY,
  payee TEXT NOT NULL,
  category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
  amount_cents INTEGER NOT NULL,
  frequency TEXT NOT NULL,          -- weekly, biweekly, monthly, annual, quarterly
  day_of_month INTEGER,             -- 1-31
  day_of_week INTEGER,              -- 0-6 (Sunday to Saturday)
  last_date TEXT NOT NULL,          -- YYYY-MM-DD
  next_date TEXT NOT NULL,          -- YYYY-MM-DD
  account_id TEXT REFERENCES accounts(id) ON DELETE SET NULL,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS recurring_candidates (
  id TEXT PRIMARY KEY,
  payee TEXT NOT NULL,
  amount_cents INTEGER NOT NULL,
  frequency TEXT NOT NULL,
  confidence REAL NOT NULL,         -- 0.0 to 1.0
  last_date TEXT NOT NULL,          -- YYYY-MM-DD
  reason TEXT,                      -- e.g., "Found 4 occurrences every 30 days"
  is_ignored INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_recurring_patterns_next_date 
  ON recurring_patterns(next_date ASC) WHERE is_active = 1;

CREATE INDEX IF NOT EXISTS idx_recurring_candidates_payee 
  ON recurring_candidates(payee) WHERE is_ignored = 0;
