import { useDb } from '@/composables/useDb'
import { v4 as uuidv4 } from 'uuid'

export type InvestmentTransactionType = 'buy' | 'sell' | 'deposit' | 'withdraw'

export interface InvestmentTransaction {
  id: string
  account_id: string
  security_id: string | null
  type: InvestmentTransactionType
  occurred_on: string
  units: number
  price: string | null
  amount: string
  commission: string
  notes: string | null
  created_at: string
  updated_at: string
}

export interface CreateInvestmentTransactionInput {
  account_id: string
  security_id?: string | null
  type: InvestmentTransactionType
  occurred_on: string
  units?: number
  price?: string | null
  amount: string
  commission?: string
  notes?: string | null
}

export function createInvestmentTransactionsRepo() {
  const db = useDb()

  async function list(filters: { account_id?: string; security_id?: string } = {}): Promise<InvestmentTransaction[]> {
    const conditions: string[] = []
    const params: any[] = []

    if (filters.account_id) {
      conditions.push('account_id = ?')
      params.push(filters.account_id)
    }
    if (filters.security_id) {
      conditions.push('security_id = ?')
      params.push(filters.security_id)
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
    return db.select<InvestmentTransaction>(
      `SELECT * FROM investment_transactions ${where} ORDER BY occurred_on DESC, created_at DESC`,
      params
    )
  }

  async function getById(id: string): Promise<InvestmentTransaction | null> {
    const rows = await db.select<InvestmentTransaction>(
      `SELECT * FROM investment_transactions WHERE id = ? LIMIT 1`,
      [id]
    )
    return rows[0] ?? null
  }

  async function update(id: string, input: Partial<CreateInvestmentTransactionInput>): Promise<InvestmentTransaction | null> {
    const now = new Date().toISOString()
    const fields: string[] = []
    const params: any[] = []

    if (input.account_id !== undefined) { fields.push('account_id = ?'); params.push(input.account_id) }
    if (input.security_id !== undefined) { fields.push('security_id = ?'); params.push(input.security_id) }
    if (input.type !== undefined) { fields.push('type = ?'); params.push(input.type) }
    if (input.occurred_on !== undefined) { fields.push('occurred_on = ?'); params.push(input.occurred_on) }
    if (input.units !== undefined) { fields.push('units = ?'); params.push(input.units) }
    if (input.price !== undefined) { fields.push('price = ?'); params.push(input.price) }
    if (input.amount !== undefined) { fields.push('amount = ?'); params.push(input.amount) }
    if (input.commission !== undefined) { fields.push('commission = ?'); params.push(input.commission) }
    if (input.notes !== undefined) { fields.push('notes = ?'); params.push(input.notes) }

    if (fields.length === 0) return getById(id)

    await db.execute(
      `UPDATE investment_transactions SET ${fields.join(', ')}, updated_at = ? WHERE id = ?`,
      [...params, now, id]
    )

    return getById(id)
  }

  async function create(input: CreateInvestmentTransactionInput): Promise<InvestmentTransaction | null> {
    const now = new Date().toISOString()
    const id = uuidv4()

    await db.execute(
      `
      INSERT INTO investment_transactions (
        id, account_id, security_id, type, occurred_on, units,
        price, amount, commission, notes, created_at, updated_at, amount_cents
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
      `,
      [
        id,
        input.account_id,
        input.security_id ?? null,
        input.type,
        input.occurred_on,
        input.units ?? 0,
        input.price ?? null,
        input.amount,
        input.commission ?? '0.0000',
        input.notes ?? null,
        now,
        now,
      ]
    )

    return getById(id)
  }

  async function remove(id: string): Promise<void> {
    await db.execute(`DELETE FROM investment_transactions WHERE id = ?`, [id])
  }

  async function getPotentialDuplicates(accountId: string, baseDate: string, amount: string): Promise<InvestmentTransaction[]> {
    const rows = await db.select<InvestmentTransaction>(`
      SELECT * FROM investment_transactions
      WHERE account_id = ?
        AND ABS(CAST(amount AS REAL)) = ABS(CAST(? AS REAL))
        AND occurred_on >= date(?, '-1 day')
        AND occurred_on <= date(?, '+1 day')
    `, [accountId, amount, baseDate, baseDate])
    return rows
  }

  return {
    list,
    getById,
    create,
    update,
    remove,
    getPotentialDuplicates,
  }
}
