-- Migration 017: Budget Rollover and Alerts support
-- 1. Add rollover settings to categories
ALTER TABLE categories ADD COLUMN rollover_enabled INTEGER NOT NULL DEFAULT 0;
ALTER TABLE categories ADD COLUMN rollover_cap TEXT NOT NULL DEFAULT '0.0000';

-- 2. Add alert tracking to budgets
ALTER TABLE budgets ADD COLUMN last_notified_pct INTEGER NOT NULL DEFAULT 0;
