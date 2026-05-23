-- 003_add_transaction_tags.sql
-- Adds tags column to transactions table to store JSON arrays

ALTER TABLE transactions ADD COLUMN tags TEXT;
