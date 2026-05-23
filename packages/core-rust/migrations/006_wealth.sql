-- Migration 006: Wealth layer schema
-- Securities / Assets list
CREATE TABLE IF NOT EXISTS securities (
  id TEXT PRIMARY KEY,
  symbol TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,                 -- stock_etf, crypto, cash, managed_fund, other
  exchange TEXT,
  currency_code TEXT NOT NULL DEFAULT 'AUD',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Investment Transactions (Buys, Sells, Cash movements)
CREATE TABLE IF NOT EXISTS investment_transactions (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  security_id TEXT REFERENCES securities(id) ON DELETE SET NULL, -- NULL for cash movements
  type TEXT NOT NULL,                 -- buy, sell, deposit, withdraw
  occurred_on TEXT NOT NULL,          -- YYYY-MM-DD
  units REAL NOT NULL DEFAULT 0,
  price_cents INTEGER,                -- Price per unit
  amount_cents INTEGER NOT NULL,      -- Total cash effect (negative for buy/withdraw, positive for sell/deposit)
  commission_cents INTEGER DEFAULT 0,
  notes TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

-- Manual Price Snapshots
CREATE TABLE IF NOT EXISTS security_prices (
  id TEXT PRIMARY KEY,
  security_id TEXT NOT NULL REFERENCES securities(id) ON DELETE CASCADE,
  price_cents INTEGER NOT NULL,
  as_of_date TEXT NOT NULL,           -- YYYY-MM-DD
  created_at TEXT NOT NULL
);

-- Indices for performance
CREATE INDEX IF NOT EXISTS idx_investment_transactions_account
  ON investment_transactions(account_id);

CREATE INDEX IF NOT EXISTS idx_investment_transactions_security
  ON investment_transactions(security_id);

CREATE INDEX IF NOT EXISTS idx_security_prices_security_date
  ON security_prices(security_id, as_of_date DESC);
