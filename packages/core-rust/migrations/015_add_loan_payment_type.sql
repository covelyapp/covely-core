-- Migration 015: Add loan_payment transaction type and default category
-- 1. Ensure a "Financial" parent category exists (in case it was deleted or never seeded)
INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at)
VALUES (
  'cat-fin-000',
  'Financial',
  'expense',
  NULL,
  '#595959',
  '🏦',
  datetime('now'),
  datetime('now')
);

-- 2. Create the "Loan Repayment" category under the Financial parent
INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at)
VALUES (
  'cat-fin-repayment',
  'Loan Repayment',
  'expense',
  'cat-fin-000', 
  '#595959',
  '🏦',
  datetime('now'),
  datetime('now')
);

-- 3. Bulk update existing data: 
-- Any "income" into a "loan" account is now a "loan_payment"
-- and if it has no category, assign the "Loan Repayment" category.
UPDATE transactions 
SET type = 'loan_payment',
    category_id = COALESCE(category_id, 'cat-fin-repayment'),
    updated_at = datetime('now')
WHERE type = 'income' 
AND account_id IN (SELECT id FROM accounts WHERE type = 'loan');
