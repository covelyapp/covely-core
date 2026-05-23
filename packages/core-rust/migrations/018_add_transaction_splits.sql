-- 018_add_transaction_splits.sql
-- 1. Add parent_id to transactions to support splitting
ALTER TABLE transactions ADD COLUMN parent_id TEXT REFERENCES transactions(id) ON DELETE CASCADE;
CREATE INDEX idx_transactions_parent_id ON transactions(parent_id);

-- 2. Add a system category for Split transactions
-- Using a fixed UUID for consistency
INSERT OR IGNORE INTO categories (id, name, kind, color, icon, created_at, updated_at)
VALUES ('cat-sys-split', 'Split', 'expense', '#8c8c8c', '✂️', datetime('now'), datetime('now'));
