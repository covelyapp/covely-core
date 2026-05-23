-- User preferences storage
CREATE TABLE IF NOT EXISTS preferences (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Seed defaults
INSERT OR IGNORE INTO preferences (key, value) VALUES ('currency', 'AUD');
INSERT OR IGNORE INTO preferences (key, value) VALUES ('locale', 'en-AU');
INSERT OR IGNORE INTO preferences (key, value) VALUES ('theme', 'system');
INSERT OR IGNORE INTO preferences (key, value) VALUES ('date_format', 'dd/MM/yyyy');
INSERT OR IGNORE INTO preferences (key, value) VALUES ('number_format', 'auto');
