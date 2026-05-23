import Database from '@tauri-apps/plugin-sql'

let dbPromise: Promise<Database> | null = null

export function useDb() {
  async function getDb() {
    if (!dbPromise) {
      dbPromise = Database.load('sqlite:finance.db')
    }
    return dbPromise
  }

  async function execute(query: string, bindValues: unknown[] = []) {
    const db = await getDb()
    return db.execute(query, bindValues)
  }

  async function select<T = Record<string, unknown>>(query: string, bindValues: unknown[] = []) {
    const db = await getDb()
    return db.select<T[]>(query, bindValues)
  }

  /**
   * Checks for essential columns and adds them if missing.
   * Useful after restoring an old database file.
   */
  async function ensureSchema() {
    const db = await getDb()
    console.log('[useDb] Running schema health check...')
    
    // 1. Check accounts table for Loan fields (Migration 013)
    const accountCols = await db.select<{ name: string }[]>("PRAGMA table_info(accounts)")
    const colNames = accountCols.map(c => (c as any).name)
    
    const missingAccountCols = [
      { name: 'interest_rate', type: 'TEXT' },
      { name: 'rate_type', type: 'TEXT' },
      { name: 'term_months', type: 'INTEGER' },
      { name: 'original_balance', type: 'TEXT' },
      { name: 'institution_name', type: 'TEXT' },
      { name: 'notes', type: 'TEXT' }
    ]

    for (const col of missingAccountCols) {
      if (!colNames.includes(col.name)) {
        console.log(`[useDb] Adding missing column: accounts.${col.name}`)
        await db.execute(`ALTER TABLE accounts ADD COLUMN ${col.name} ${col.type}`)
      }
    }

    // 2. Check categories table for exclusion flag (Migration 008)
    const catCols = await db.select<{ name: string }[]>("PRAGMA table_info(categories)")
    const catColNames = catCols.map(c => (c as any).name)
    if (!catColNames.includes('is_excluded_from_reports')) {
      console.log(`[useDb] Adding missing column: categories.is_excluded_from_reports`)
      await db.execute(`ALTER TABLE categories ADD COLUMN is_excluded_from_reports INTEGER DEFAULT 0`)
    }

    // 3. Check import_batches table for metadata (Migration for Review Screen)
    const batchCols = await db.select<{ name: string }[]>("PRAGMA table_info(import_batches)")
    const batchColNames = batchCols.map(c => (c as any).name)
    if (!batchColNames.includes('metadata')) {
      console.log(`[useDb] Adding missing column: import_batches.metadata`)
      await db.execute(`ALTER TABLE import_batches ADD COLUMN metadata TEXT`)
    }
    
    // 4. Check transactions table for Split fields (Migration 018)
    const txnCols = await db.select<{ name: string }[]>("PRAGMA table_info(transactions)")
    const txnColNames = txnCols.map(c => (c as any).name)
    if (!txnColNames.includes('parent_id')) {
      console.log(`[useDb] Adding missing column: transactions.parent_id`)
      await db.execute(`ALTER TABLE transactions ADD COLUMN parent_id TEXT REFERENCES transactions(id) ON DELETE CASCADE`)
      await db.execute(`CREATE INDEX IF NOT EXISTS idx_transactions_parent_id ON transactions(parent_id)`)
    }

    // 5. Ensure "Split" system category exists
    const splitCat = await db.select<{ id: string }[]>("SELECT id FROM categories WHERE id = 'cat-sys-split'")
    if (splitCat.length === 0) {
      console.log(`[useDb] Seeding "Split" system category`)
      await db.execute(`
        INSERT OR IGNORE INTO categories (id, name, kind, color, icon, created_at, updated_at)
        VALUES ('cat-sys-split', 'Split', 'expense', '#8c8c8c', '✂️', datetime('now'), datetime('now'))
      `)
    }

    console.log('[useDb] Schema check complete.')
  }

  async function closeDb() {
    if (dbPromise) {
      const db = await dbPromise
      await db.close()
      dbPromise = null
    }
  }

  return {
    getDb,
    execute,
    select,
    ensureSchema,
    closeDb,
  }
}
