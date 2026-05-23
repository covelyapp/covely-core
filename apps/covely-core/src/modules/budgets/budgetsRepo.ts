import { useDb } from '@/composables/useDb'
import { v4 as uuidv4 } from 'uuid'
import Big from 'big.js'

export interface Budget {
  id: string
  category_id: string
  year_month: string        // "YYYY-MM"
  amount: string
  created_at: string
  updated_at: string
}

export interface BudgetRow {
  id: string | null
  category_id: string
  category_name: string
  year_month: string
  budget: string
  spent: string
  rollover_amount: string
  effective_budget: string
  remaining: string
  variance_pct: number | null   // spent / effective_budget * 100, null if no budget set
  rollover_enabled: boolean
  rollover_cap: string
}

export interface BudgetSummary {
  totalBudgeted: string
  totalSpent: string
  totalRemaining: string
  overBudgetCount: number
  uncategorisedSpent: string
}

export function createBudgetsRepo() {
  const db = useDb()

  /**
   * Returns all expense categories that either have a budget for the given month
   * OR have transactions in that month, joined with their actual spend.
   * Also returns uncategorised spend as a synthetic row.
   */
  async function list(yearMonth: string): Promise<{ rows: BudgetRow[], uncategorised: string }> {
    // Get rows for categories with budgets or with transactions in this month
    const rows = await db.select<{
      id: string | null
      category_id: string
      category_name: string
      year_month: string
      budget: string
      spent: string
      rollover_enabled: number
      rollover_cap: string
    }>(`
      SELECT
        b.id,
        c.id       AS category_id,
        c.name     AS category_name,
        COALESCE(b.year_month, ?) AS year_month,
        COALESCE(b.amount, '0.0000') AS budget,
        printf('%.4f', COALESCE(txn_sum.spent, 0)) AS spent,
        c.*
      FROM categories c
      LEFT JOIN budgets b
        ON b.category_id = c.id AND b.year_month = ?
      LEFT JOIN (
        SELECT category_id, SUM(ABS(CAST(amount AS REAL))) AS spent
        FROM transactions
        WHERE type = 'expense'
          AND status != 'void'
          AND category_id != 'cat-sys-split'
          AND substr(occurred_on, 1, 7) = ?
        GROUP BY category_id
      ) txn_sum ON txn_sum.category_id = c.id
      WHERE c.kind = 'expense'
        AND (b.id IS NOT NULL OR txn_sum.spent IS NOT NULL)
      ORDER BY c.name ASC
    `, [yearMonth, yearMonth, yearMonth])

    // Get uncategorised expense spend
    const uncatRows = await db.select<{ spent: string }>(`
      SELECT printf('%.4f', COALESCE(SUM(ABS(CAST(amount AS REAL))), 0)) AS spent
      FROM transactions
      WHERE type = 'expense'
        AND status != 'void'
        AND category_id IS NULL
        AND category_id != 'cat-sys-split'
        AND substr(occurred_on, 1, 7) = ?
    `, [yearMonth])

    const uncategorised = uncatRows[0]?.spent ?? '0.0000'

    // --- ROLLOVER CALCULATION ---
    // Fetch all prior budgets and spending for categories with rollover enabled to calculate cumulative rollover
    const rolloverCategories = rows.filter(r => r.rollover_enabled === 1).map(r => r.category_id)
    const rolloverMap = new Map<string, string>()

    if (rolloverCategories.length > 0) {
      const priorBudgets = await db.select<{ category_id: string, year_month: string, amount: string, rollover_cap: string }>(`
        SELECT b.category_id, b.year_month, b.amount, c.*
        FROM budgets b
        JOIN categories c ON c.id = b.category_id
        WHERE c.rollover_enabled = 1 AND b.year_month < ?
        ORDER BY b.category_id, b.year_month ASC
      `, [yearMonth])

      const priorSpending = await db.select<{ category_id: string, year_month: string, spent: string }>(`
        SELECT category_id, substr(occurred_on, 1, 7) as year_month, printf('%.4f', SUM(ABS(CAST(amount AS REAL)))) AS spent
        FROM transactions
        WHERE type = 'expense' AND status != 'void' AND category_id != 'cat-sys-split' AND substr(occurred_on, 1, 7) < ?
        GROUP BY category_id, substr(occurred_on, 1, 7)
      `, [yearMonth])

      // Group data by category
      const budgetsByCat = priorBudgets.reduce((acc, b) => {
        if (!acc[b.category_id]) acc[b.category_id] = []
        acc[b.category_id].push(b)
        return acc
      }, {} as Record<string, typeof priorBudgets>)

      const spentByCat = priorSpending.reduce((acc, s) => {
        if (!acc[s.category_id]) acc[s.category_id] = {}
        acc[s.category_id][s.year_month] = s.spent
        return acc
      }, {} as Record<string, Record<string, string>>)

      for (const catId of rolloverCategories) {
        let accumulated = new Big(0)
        const budgets = budgetsByCat[catId] || []
        const spending = spentByCat[catId] || {}

        for (const b of budgets) {
          const baseBudget = new Big(b.amount)
          const spent = new Big(spending[b.year_month] || '0.0000')
          const cap = new Big(b.rollover_cap || '0.0000')

          const effectiveBudget = baseBudget.plus(accumulated)
          const remaining = effectiveBudget.minus(spent)

          accumulated = remaining.gt(0) ? remaining : new Big(0)
          if (cap.gt(0) && accumulated.gt(cap)) {
            accumulated = cap
          }
        }
        rolloverMap.set(catId, accumulated.toFixed(4))
      }
    }

    const budgetRows: BudgetRow[] = rows.map(r => {
      const budgetBig = new Big(r.budget || '0.0000')
      const rolloverBig = new Big(rolloverMap.get(r.category_id) || '0.0000')
      const effectiveBudgetBig = budgetBig.plus(rolloverBig)
      const spentBig = new Big(r.spent || '0.0000')
      const remaining = effectiveBudgetBig.minus(spentBig).toFixed(4)
      
      const variance_pct = effectiveBudgetBig.gt(0)
        ? Math.round(spentBig.div(effectiveBudgetBig).times(100).toNumber())
        : null
      return {
        id: r.id,
        category_id: r.category_id,
        category_name: r.category_name,
        year_month: r.year_month,
        budget: r.budget,
        spent: r.spent,
        rollover_amount: rolloverBig.toFixed(4),
        effective_budget: effectiveBudgetBig.toFixed(4),
        remaining,
        variance_pct,
        rollover_enabled: (r.rollover_enabled ?? 0) === 1,
        rollover_cap: r.rollover_cap ?? '0.0000',
      }
    })

    return { rows: budgetRows, uncategorised }
  }

  /**
   * Upsert a budget for a category/month. Creates or updates.
   */
  async function upsert(categoryId: string, yearMonth: string, amount: string): Promise<void> {
    const now = new Date().toISOString()
    // Check if exists first
    const existing = await db.select<{ id: string }>(`
      SELECT id FROM budgets WHERE category_id = ? AND year_month = ? LIMIT 1
    `, [categoryId, yearMonth])

    if (existing.length > 0) {
      await db.execute(`
        UPDATE budgets SET amount = ?, updated_at = ? WHERE id = ?
      `, [amount, now, existing[0].id])
    } else {
      await db.execute(`
        INSERT INTO budgets (id, category_id, year_month, amount, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `, [uuidv4(), categoryId, yearMonth, amount, now, now])
    }
  }

  /**
   * Remove a budget row by id.
   */
  async function remove(id: string): Promise<void> {
    await db.execute(`DELETE FROM budgets WHERE id = ?`, [id])
  }

  /**
   * Get all distinct months that have budgets, descending order (for source picker).
   */
  async function getDistinctMonths(): Promise<string[]> {
    const rows = await db.select<{ year_month: string }>(`
      SELECT DISTINCT year_month FROM budgets ORDER BY year_month DESC
    `)
    return rows.map(r => r.year_month)
  }

  /**
   * Copy budgets from sourceMonth into targetMonth.
   * Skips category/month pairs that already exist in targetMonth.
   * Returns the number of budgets copied.
   */
  async function copyForward(sourceMonth: string, targetMonth: string): Promise<number> {
    const now = new Date().toISOString()

    // Get budgets from source that don't already exist in target
    const sources = await db.select<{ category_id: string; amount: string }>(`
      SELECT category_id, amount FROM budgets
      WHERE year_month = ?
        AND category_id NOT IN (
          SELECT category_id FROM budgets WHERE year_month = ?
        )
    `, [sourceMonth, targetMonth])

    for (const row of sources) {
      await db.execute(`
        INSERT INTO budgets (id, category_id, year_month, amount, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
      `, [uuidv4(), row.category_id, targetMonth, row.amount, now, now])
    }

    return sources.length
  }

  return { list, upsert, remove, getDistinctMonths, copyForward }
}
