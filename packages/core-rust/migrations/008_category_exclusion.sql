-- Add exclusion flag to categories
ALTER TABLE categories ADD COLUMN is_excluded_from_reports INTEGER DEFAULT 0;
