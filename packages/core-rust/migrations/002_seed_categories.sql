-- 002_seed_categories.sql
-- Default category set for Australian household budgeting.
-- Uses INSERT OR IGNORE so re-running is safe.
-- All IDs are fixed UUIDs so foreign keys stay stable across installs.

-- ── INCOME (parent) ──────────────────────────────────────────────────────────
INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-inc-000', 'Income',            'income', NULL,         '#18a058', '💰', datetime('now'), datetime('now'));

-- Income children
INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-inc-001', 'Salary & Wages',    'income', 'cat-inc-000', '#18a058', '💼', datetime('now'), datetime('now')),
  ('cat-inc-002', 'Freelance',         'income', 'cat-inc-000', '#36b86e', '🧑‍💻', datetime('now'), datetime('now')),
  ('cat-inc-003', 'Investment Income', 'income', 'cat-inc-000', '#36b86e', '📈', datetime('now'), datetime('now')),
  ('cat-inc-004', 'Rental Income',     'income', 'cat-inc-000', '#36b86e', '🏠', datetime('now'), datetime('now')),
  ('cat-inc-005', 'Government Payments','income','cat-inc-000', '#7ec8a0', '🏛️', datetime('now'), datetime('now')),
  ('cat-inc-006', 'Tax Refund',        'income', 'cat-inc-000', '#7ec8a0', '🧾', datetime('now'), datetime('now')),
  ('cat-inc-007', 'Other Income',      'income', 'cat-inc-000', '#b5e0c8', '💵', datetime('now'), datetime('now'));

-- ── HOUSING (parent) ─────────────────────────────────────────────────────────
INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-hou-000', 'Housing',           'expense', NULL,          '#4096ff', '🏡', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-hou-001', 'Rent',              'expense', 'cat-hou-000', '#4096ff', '🔑', datetime('now'), datetime('now')),
  ('cat-hou-002', 'Mortgage',          'expense', 'cat-hou-000', '#4096ff', '🏦', datetime('now'), datetime('now')),
  ('cat-hou-003', 'Home Insurance',    'expense', 'cat-hou-000', '#6eb5ff', '🛡️', datetime('now'), datetime('now')),
  ('cat-hou-004', 'Council Rates',     'expense', 'cat-hou-000', '#6eb5ff', '🏛️', datetime('now'), datetime('now')),
  ('cat-hou-005', 'Body Corporate',    'expense', 'cat-hou-000', '#6eb5ff', '🏢', datetime('now'), datetime('now')),
  ('cat-hou-006', 'Repairs & Maintenance','expense','cat-hou-000','#a8d4ff','🔧', datetime('now'), datetime('now'));

-- ── UTILITIES ────────────────────────────────────────────────────────────────
INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-utl-000', 'Utilities',         'expense', NULL,          '#722ed1', '⚡', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-utl-001', 'Electricity',       'expense', 'cat-utl-000', '#9254de', '💡', datetime('now'), datetime('now')),
  ('cat-utl-002', 'Gas',               'expense', 'cat-utl-000', '#9254de', '🔥', datetime('now'), datetime('now')),
  ('cat-utl-003', 'Water',             'expense', 'cat-utl-000', '#9254de', '💧', datetime('now'), datetime('now')),
  ('cat-utl-004', 'Internet',          'expense', 'cat-utl-000', '#b37feb', '📶', datetime('now'), datetime('now')),
  ('cat-utl-005', 'Mobile Phone',      'expense', 'cat-utl-000', '#b37feb', '📱', datetime('now'), datetime('now'));

-- ── GROCERIES ────────────────────────────────────────────────────────────────
INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-groc-000', 'Groceries',        'expense', NULL,          '#fa8c16', '🛒', datetime('now'), datetime('now'));

-- ── DINING & COFFEE ──────────────────────────────────────────────────────────
INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-din-000', 'Dining & Eating Out','expense', NULL,         '#d4380d', '🍽️', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-din-001', 'Restaurants',       'expense', 'cat-din-000', '#d4380d', '🍴', datetime('now'), datetime('now')),
  ('cat-din-002', 'Cafes & Coffee',    'expense', 'cat-din-000', '#ff7a45', '☕', datetime('now'), datetime('now')),
  ('cat-din-003', 'Takeaway',          'expense', 'cat-din-000', '#ff7a45', '🥡', datetime('now'), datetime('now')),
  ('cat-din-004', 'Alcohol',           'expense', 'cat-din-000', '#ffa940', '🍺', datetime('now'), datetime('now'));

-- ── TRANSPORT ────────────────────────────────────────────────────────────────
INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-trn-000', 'Transport',         'expense', NULL,          '#08979c', '🚗', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-trn-001', 'Fuel',              'expense', 'cat-trn-000', '#08979c', '⛽', datetime('now'), datetime('now')),
  ('cat-trn-002', 'Public Transport',  'expense', 'cat-trn-000', '#13c2c2', '🚉', datetime('now'), datetime('now')),
  ('cat-trn-003', 'Car Registration',  'expense', 'cat-trn-000', '#13c2c2', '📋', datetime('now'), datetime('now')),
  ('cat-trn-004', 'Car Insurance',     'expense', 'cat-trn-000', '#36cfc9', '🛡️', datetime('now'), datetime('now')),
  ('cat-trn-005', 'Parking & Tolls',   'expense', 'cat-trn-000', '#36cfc9', '🅿️', datetime('now'), datetime('now')),
  ('cat-trn-006', 'Ride Share',        'expense', 'cat-trn-000', '#87e8de', '🚕', datetime('now'), datetime('now'));

-- ── HEALTH & WELLBEING ───────────────────────────────────────────────────────
INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-hlt-000', 'Health & Wellbeing','expense', NULL,          '#eb2f96', '🏥', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-hlt-001', 'Medical & Doctor',  'expense', 'cat-hlt-000', '#eb2f96', '🩺', datetime('now'), datetime('now')),
  ('cat-hlt-002', 'Pharmacy',          'expense', 'cat-hlt-000', '#f759ab', '💊', datetime('now'), datetime('now')),
  ('cat-hlt-003', 'Health Insurance',  'expense', 'cat-hlt-000', '#ff85c2', '🏥', datetime('now'), datetime('now')),
  ('cat-hlt-004', 'Gym & Fitness',     'expense', 'cat-hlt-000', '#ff85c2', '🏋️', datetime('now'), datetime('now')),
  ('cat-hlt-005', 'Dental',            'expense', 'cat-hlt-000', '#ffadd2', '🦷', datetime('now'), datetime('now'));

-- ── SHOPPING ─────────────────────────────────────────────────────────────────
INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-shp-000', 'Shopping',          'expense', NULL,          '#531dab', '🛍️', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-shp-001', 'Clothing & Shoes',  'expense', 'cat-shp-000', '#531dab', '👗', datetime('now'), datetime('now')),
  ('cat-shp-002', 'Electronics',       'expense', 'cat-shp-000', '#7e3ff2', '💻', datetime('now'), datetime('now')),
  ('cat-shp-003', 'Household Items',   'expense', 'cat-shp-000', '#9254de', '🪑', datetime('now'), datetime('now')),
  ('cat-shp-004', 'Personal Care',     'expense', 'cat-shp-000', '#b37feb', '🧴', datetime('now'), datetime('now'));

-- ── ENTERTAINMENT ────────────────────────────────────────────────────────────
INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-ent-000', 'Entertainment',     'expense', NULL,          '#c41d7f', '🎬', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-ent-001', 'Streaming Services','expense', 'cat-ent-000', '#c41d7f', '📺', datetime('now'), datetime('now')),
  ('cat-ent-002', 'Events & Concerts', 'expense', 'cat-ent-000', '#eb4aaa', '🎟️', datetime('now'), datetime('now')),
  ('cat-ent-003', 'Hobbies',           'expense', 'cat-ent-000', '#ff7eb3', '🎨', datetime('now'), datetime('now')),
  ('cat-ent-004', 'Books & Magazines', 'expense', 'cat-ent-000', '#ffadd2', '📚', datetime('now'), datetime('now')),
  ('cat-ent-005', 'Gaming',            'expense', 'cat-ent-000', '#ffadd2', '🎮', datetime('now'), datetime('now'));

-- ── EDUCATION ────────────────────────────────────────────────────────────────
INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-edu-000', 'Education',         'expense', NULL,          '#1d39c4', '🎓', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-edu-001', 'School & Childcare','expense', 'cat-edu-000', '#1d39c4', '🏫', datetime('now'), datetime('now')),
  ('cat-edu-002', 'Courses & Training','expense', 'cat-edu-000', '#2f54eb', '📖', datetime('now'), datetime('now')),
  ('cat-edu-003', 'HECS / Student Loan','expense','cat-edu-000', '#597ef7', '🏛️', datetime('now'), datetime('now'));

-- ── TRAVEL ───────────────────────────────────────────────────────────────────
INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-trv-000', 'Travel',            'expense', NULL,          '#096dd9', '✈️', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-trv-001', 'Flights',           'expense', 'cat-trv-000', '#096dd9', '🛫', datetime('now'), datetime('now')),
  ('cat-trv-002', 'Accommodation',     'expense', 'cat-trv-000', '#1890ff', '🏨', datetime('now'), datetime('now')),
  ('cat-trv-003', 'Activities',        'expense', 'cat-trv-000', '#40a9ff', '🤿', datetime('now'), datetime('now'));

-- ── FINANCIAL ────────────────────────────────────────────────────────────────
INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-fin-000', 'Financial',         'expense', NULL,          '#595959', '🏦', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-fin-001', 'Bank Fees',         'expense', 'cat-fin-000', '#595959', '💳', datetime('now'), datetime('now')),
  ('cat-fin-002', 'Interest Charges',  'expense', 'cat-fin-000', '#8c8c8c', '📊', datetime('now'), datetime('now')),
  ('cat-fin-003', 'Superannuation',    'expense', 'cat-fin-000', '#8c8c8c', '🔒', datetime('now'), datetime('now')),
  ('cat-fin-004', 'Investments',       'expense', 'cat-fin-000', '#bfbfbf', '📈', datetime('now'), datetime('now')),
  ('cat-fin-005', 'Life Insurance',    'expense', 'cat-fin-000', '#bfbfbf', '🛡️', datetime('now'), datetime('now'));

-- ── PETS ─────────────────────────────────────────────────────────────────────
INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-pet-000', 'Pets',              'expense', NULL,          '#d48806', '🐾', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-pet-001', 'Vet & Medical',     'expense', 'cat-pet-000', '#d48806', '🩺', datetime('now'), datetime('now')),
  ('cat-pet-002', 'Pet Food',          'expense', 'cat-pet-000', '#faad14', '🦴', datetime('now'), datetime('now')),
  ('cat-pet-003', 'Grooming',          'expense', 'cat-pet-000', '#ffd666', '✂️', datetime('now'), datetime('now'));

-- ── GIVING ───────────────────────────────────────────────────────────────────
INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-giv-000', 'Giving',            'expense', NULL,          '#389e0d', '❤️', datetime('now'), datetime('now'));

INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-giv-001', 'Charity & Donations','expense','cat-giv-000', '#52c41a', '🤝', datetime('now'), datetime('now')),
  ('cat-giv-002', 'Gifts',             'expense', 'cat-giv-000', '#95de64', '🎁', datetime('now'), datetime('now'));

-- ── OTHER ────────────────────────────────────────────────────────────────────
INSERT OR IGNORE INTO categories (id, name, kind, parent_id, color, icon, created_at, updated_at) VALUES
  ('cat-oth-000', 'Other Expenses',    'expense', NULL,          '#8c8c8c', '📦', datetime('now'), datetime('now'));
