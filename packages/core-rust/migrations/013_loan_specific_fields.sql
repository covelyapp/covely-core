-- Migration 013: Loan-specific fields
ALTER TABLE accounts ADD COLUMN interest_rate TEXT;
ALTER TABLE accounts ADD COLUMN rate_type TEXT; -- fixed, variable
ALTER TABLE accounts ADD COLUMN term_months INTEGER;
ALTER TABLE accounts ADD COLUMN original_balance TEXT;
