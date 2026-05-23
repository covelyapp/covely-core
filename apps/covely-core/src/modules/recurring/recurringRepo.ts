import { useDb } from '@/composables/useDb'
import { v4 as uuidv4 } from 'uuid'

export type RecurringFrequency = 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'annual'

export interface RecurringPattern {
  id: string
  payee: string
  category_id: string | null
  amount_cents: number
  frequency: RecurringFrequency
  day_of_month: number | null
  day_of_week: number | null
  last_date: string
  next_date: string
  account_id: string | null
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface RecurringCandidate {
  id: string
  payee: string
  amount_cents: number
  frequency: RecurringFrequency
  confidence: number
  last_date: string
  reason: string | null
  is_ignored: boolean
  created_at: string
}

export interface CreateRecurringPatternInput {
  payee: string
  category_id?: string | null
  amount_cents: number
  frequency: RecurringFrequency
  day_of_month?: number | null
  day_of_week?: number | null
  last_date: string
  next_date: string
  account_id?: string | null
}

export function createRecurringRepo() {
  const db = useDb()

  // ── Patterns ──

  async function listPatterns(activeOnly = false): Promise<RecurringPattern[]> {
    let query = 'SELECT * FROM recurring_patterns'
    if (activeOnly) {
      query += ' WHERE is_active = 1'
    }
    query += ' ORDER BY next_date ASC'
    
    const rows = await db.select<any>(query)
    return rows.map((r: any) => ({
      ...r,
      is_active: r.is_active === 1
    }))
  }

  async function createPattern(input: CreateRecurringPatternInput): Promise<RecurringPattern> {
    const id = uuidv4()
    const now = new Date().toISOString()

    await db.execute(
      `INSERT INTO recurring_patterns (
        id, payee, category_id, amount_cents, frequency,
        day_of_month, day_of_week, last_date, next_date,
        account_id, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      [
        id,
        input.payee,
        input.category_id ?? null,
        input.amount_cents,
        input.frequency,
        input.day_of_month ?? null,
        input.day_of_week ?? null,
        input.last_date,
        input.next_date,
        input.account_id ?? null,
        now,
        now
      ]
    )

    const pattern = await getPatternById(id)
    if (!pattern) throw new Error('Failed to create recurring pattern')
    return pattern
  }

  async function getPatternById(id: string): Promise<RecurringPattern | null> {
    const rows = await db.select<any>('SELECT * FROM recurring_patterns WHERE id = ?', [id])
    if (!rows[0]) return null
    return {
      ...rows[0],
      is_active: rows[0].is_active === 1
    }
  }

  async function updatePattern(id: string, updates: Partial<RecurringPattern>): Promise<void> {
    const now = new Date().toISOString()
    const fields: string[] = []
    const params: any[] = []

    Object.entries(updates).forEach(([key, value]) => {
      if (['id', 'created_at', 'updated_at'].includes(key)) return
      fields.push(`${key} = ?`)
      params.push(key === 'is_active' ? (value ? 1 : 0) : value)
    })

    if (fields.length === 0) return

    fields.push('updated_at = ?')
    params.push(now)
    params.push(id)

    await db.execute(
      `UPDATE recurring_patterns SET ${fields.join(', ')} WHERE id = ?`,
      params
    )
  }

  async function deletePattern(id: string): Promise<void> {
    await db.execute('DELETE FROM recurring_patterns WHERE id = ?', [id])
  }

  // ── Candidates ──

  async function listCandidates(includeIgnored = false): Promise<RecurringCandidate[]> {
    let query = 'SELECT * FROM recurring_candidates'
    if (!includeIgnored) {
      query += ' WHERE is_ignored = 0'
    }
    query += ' ORDER BY confidence DESC'
    
    const rows = await db.select<any>(query)
    return rows.map((r: any) => ({
      ...r,
      is_ignored: r.is_ignored === 1
    }))
  }

  async function bulkCreateCandidates(candidates: Omit<RecurringCandidate, 'id' | 'created_at' | 'is_ignored'>[]): Promise<void> {
    if (candidates.length === 0) return

    const now = new Date().toISOString()
    
    // Clear old non-ignored candidates before inserting new ones to avoid stale suggestions
    await db.execute('DELETE FROM recurring_candidates WHERE is_ignored = 0')

    for (const c of candidates) {
      await db.execute(
        `INSERT INTO recurring_candidates (
          id, payee, amount_cents, frequency, confidence,
          last_date, reason, is_ignored, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
        [uuidv4(), c.payee, c.amount_cents, c.frequency, c.confidence, c.last_date, c.reason, now]
      )
    }
  }

  async function ignoreCandidate(id: string): Promise<void> {
    await db.execute('UPDATE recurring_candidates SET is_ignored = 1 WHERE id = ?', [id])
  }

  return {
    listPatterns,
    createPattern,
    getPatternById,
    updatePattern,
    deletePattern,
    listCandidates,
    bulkCreateCandidates,
    ignoreCandidate
  }
}
