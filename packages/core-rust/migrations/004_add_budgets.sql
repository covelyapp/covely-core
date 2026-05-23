-- Migration 004: Add budgets table
CREATE TABLE IF NOT EXISTS budgets (
  id           TEXT PRIMARY KEY,
  category_id  TEXT NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
  year_month   TEXT NOT NULL,            -- e.g. "2025-04"
  amount_cents INTEGER NOT NULL DEFAULT 0,
  created_at   TEXT NOT NULL,
  updated_at   TEXT NOT NULL,
  UNIQUE(category_id, year_month)
);

CREATE INDEX IF NOT EXISTS idx_budgets_month ON budgets(year_month);
