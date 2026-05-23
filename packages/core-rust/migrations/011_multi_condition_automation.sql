-- Migration 011: Add multi-condition support to automation rules
ALTER TABLE automation_rules ADD COLUMN conditions_json TEXT;

-- Backfill existing rules into the JSON format for backward compatibility
-- This creates a single-element array containing the current condition
UPDATE automation_rules 
SET conditions_json = (
  '[' || 
  '{"field":"' || match_field || '","type":"' || match_type || '","value":"' || REPLACE(match_value, '"', '\"') || '"}' || 
  ']'
)
WHERE conditions_json IS NULL;
