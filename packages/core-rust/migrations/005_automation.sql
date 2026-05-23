-- Migration 005: Add automation rules and import templates tables
CREATE TABLE IF NOT EXISTS import_templates (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL UNIQUE,
  delimiter   TEXT NOT NULL DEFAULT ',',
  date_format TEXT NOT NULL DEFAULT 'YYYY-MM-DD',
  has_header_row INTEGER NOT NULL DEFAULT 1,
  amount_sign_convention TEXT NOT NULL DEFAULT 'single-signed',
  column_mapping TEXT NOT NULL,
  created_at  TEXT NOT NULL,
  updated_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS automation_rules (
  id             TEXT PRIMARY KEY,
  name           TEXT,
  priority       INTEGER NOT NULL DEFAULT 0,
  match_field    TEXT NOT NULL,
  match_type     TEXT NOT NULL,
  match_value    TEXT NOT NULL,
  action_category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
  action_merchant_name TEXT,
  apply_to_existing INTEGER DEFAULT 0,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);
