-- Migration 012: Add is_enabled to automation rules
ALTER TABLE automation_rules ADD COLUMN is_enabled INTEGER NOT NULL DEFAULT 1;
