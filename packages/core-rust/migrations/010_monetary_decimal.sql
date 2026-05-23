-- Migration 010: High-precision monetary decimal storage
-- 1. Accounts
ALTER TABLE accounts ADD COLUMN opening_balance TEXT DEFAULT '0.0000';
UPDATE accounts SET opening_balance = printf('%.4f', CAST(opening_balance_cents AS REAL) / 100.0);

-- 2. Transactions
ALTER TABLE transactions ADD COLUMN amount TEXT DEFAULT '0.0000';
UPDATE transactions SET amount = printf('%.4f', CAST(amount_cents AS REAL) / 100.0);

-- 3. Net Worth Snapshots
ALTER TABLE net_worth_snapshots ADD COLUMN assets TEXT DEFAULT '0.0000';
ALTER TABLE net_worth_snapshots ADD COLUMN liabilities TEXT DEFAULT '0.0000';
ALTER TABLE net_worth_snapshots ADD COLUMN net_worth TEXT DEFAULT '0.0000';
UPDATE net_worth_snapshots SET 
  assets = printf('%.4f', CAST(assets_cents AS REAL) / 100.0),
  liabilities = printf('%.4f', CAST(liabilities_cents AS REAL) / 100.0),
  net_worth = printf('%.4f', CAST(net_worth_cents AS REAL) / 100.0);

-- 4. Budgets
ALTER TABLE budgets ADD COLUMN amount TEXT DEFAULT '0.0000';
UPDATE budgets SET amount = printf('%.4f', CAST(amount_cents AS REAL) / 100.0);

-- 5. Investment Transactions
ALTER TABLE investment_transactions ADD COLUMN price TEXT;
ALTER TABLE investment_transactions ADD COLUMN amount TEXT DEFAULT '0.0000';
ALTER TABLE investment_transactions ADD COLUMN commission TEXT DEFAULT '0.0000';
UPDATE investment_transactions SET 
  price = CASE WHEN price_cents IS NOT NULL THEN printf('%.4f', CAST(price_cents AS REAL) / 100.0) ELSE NULL END,
  amount = printf('%.4f', CAST(amount_cents AS REAL) / 100.0),
  commission = printf('%.4f', CAST(commission_cents AS REAL) / 100.0);

-- 6. Security Prices
ALTER TABLE security_prices ADD COLUMN price TEXT DEFAULT '0.0000';
UPDATE security_prices SET price = printf('%.4f', CAST(price_cents AS REAL) / 100.0);
