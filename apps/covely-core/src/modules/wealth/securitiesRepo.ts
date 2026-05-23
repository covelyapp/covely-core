import { useDb } from '@/composables/useDb'
import { v4 as uuidv4 } from 'uuid'

export type SecurityType = 'stock' | 'mf_etf' | 'bonds' | 'commodities' | 'crypto' | 'cash' | 'managed_fund' | 'other' | 'stock_etf'

export interface Security {
  id: string
  symbol: string
  name: string
  type: SecurityType
  exchange: string | null
  currency_code: string
  created_at: string
  updated_at: string
}

export interface CreateSecurityInput {
  symbol: string
  name: string
  type: SecurityType
  exchange?: string | null
  currency_code?: string
}

export interface SecurityPriceSnapshot {
  id: string
  security_id: string
  price: string
  as_of_date: string
  created_at: string
}

export function createSecuritiesRepo() {
  const db = useDb()

  async function list(): Promise<Security[]> {
    return db.select<Security>(`SELECT * FROM securities ORDER BY type ASC, symbol ASC`)
  }

  async function getById(id: string): Promise<Security | null> {
    const rows = await db.select<Security>(`SELECT * FROM securities WHERE id = ? LIMIT 1`, [id])
    return rows[0] ?? null
  }

  async function create(input: CreateSecurityInput): Promise<Security | null> {
    const now = new Date().toISOString()
    const id = uuidv4()

    await db.execute(
      `
      INSERT INTO securities (id, symbol, name, type, exchange, currency_code, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        id,
        input.symbol,
        input.name,
        input.type,
        input.exchange ?? null,
        input.currency_code ?? 'AUD',
        now,
        now,
      ]
    )

    return getById(id)
  }

  async function update(id: string, input: Partial<CreateSecurityInput>): Promise<Security | null> {
    const now = new Date().toISOString()
    const current = await getById(id)
    if (!current) throw new Error('Security not found')

    await db.execute(
      `
      UPDATE securities
      SET symbol = ?, name = ?, type = ?, exchange = ?, currency_code = ?, updated_at = ?
      WHERE id = ?
      `,
      [
        input.symbol ?? current.symbol,
        input.name ?? current.name,
        input.type ?? current.type,
        input.exchange ?? current.exchange,
        input.currency_code ?? current.currency_code,
        now,
        id,
      ]
    )

    return getById(id)
  }

  async function remove(id: string): Promise<void> {
    await db.execute(`DELETE FROM securities WHERE id = ?`, [id])
  }

  // --- Price Snapshot Methods ---

  async function addPriceSnapshot(securityId: string, price: string, asOfDate: string): Promise<void> {
    const now = new Date().toISOString()
    const id = uuidv4()
    await db.execute(
      `INSERT INTO security_prices (id, security_id, price, as_of_date, created_at, price_cents) VALUES (?, ?, ?, ?, ?, 0)`,
      [id, securityId, price, asOfDate, now]
    )
  }

  async function getLatestPrices(): Promise<Map<string, string>> {
    const rows = await db.select<{ security_id: string; price: string }>(`
      SELECT p.security_id, p.price
      FROM (
        SELECT security_id, price, as_of_date, created_at FROM security_prices
        UNION ALL
        SELECT security_id, price, occurred_on as as_of_date, created_at FROM investment_transactions WHERE price IS NOT NULL
      ) p
      INNER JOIN (
        SELECT security_id, MAX(as_of_date || '_' || created_at) as max_timestamp
        FROM (
          SELECT security_id, as_of_date, created_at FROM security_prices
          UNION ALL
          SELECT security_id, occurred_on as as_of_date, created_at FROM investment_transactions WHERE price IS NOT NULL
        )
        GROUP BY security_id
      ) m ON p.security_id = m.security_id AND (p.as_of_date || '_' || p.created_at) = m.max_timestamp
    `)
    const map = new Map<string, string>()
    for (const row of rows) {
      map.set(row.security_id, row.price)
    }
    return map
  }

  async function search(query: string): Promise<Security[]> {
    const pattern = `%${query}%`
    return db.select<Security>(
      `SELECT * FROM securities WHERE (symbol LIKE ? OR name LIKE ?) ORDER BY symbol ASC LIMIT 20`,
      [pattern, pattern]
    )
  }

  return {
    list,
    getById,
    create,
    update,
    remove,
    addPriceSnapshot,
    getLatestPrices,
    search,
  }
}
