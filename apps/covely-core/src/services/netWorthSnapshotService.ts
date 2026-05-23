import { useDb } from '@/composables/useDb'
import { createAccountsRepo, getBreakdownCategory } from '@/modules/accounts/accountsRepo'
import { v4 as uuidv4 } from 'uuid'
import Big from 'big.js'
import { usePreferences } from '@/composables/usePreferences'

export interface NetWorthSnapshot {
  id: string
  snapshot_date: string          // YYYY-MM-DD
  assets: string
  liabilities: string
  net_worth: string
  breakdown_json: string | null
  created_at: string
}

/**
 * Take (or refresh) a net worth snapshot for a given date.
 * Uses current live data. Defaults to today.
 */
export async function takeNetWorthSnapshot(date?: string): Promise<NetWorthSnapshot> {
  const accountsRepo = createAccountsRepo()
  const { getExchangeRate } = usePreferences()
  const snapshotDate = date ?? new Date().toISOString().split('T')[0]

  const accounts = await accountsRepo.listWithBalances(false)

  let totalAssets = new Big(0)
  let totalLiabilities = new Big(0)
  const breakdown: Record<string, Big> = {}

  accounts.forEach(a => {
    const rate = new Big(getExchangeRate(a.currency_code))
    
    const groupCategory = getBreakdownCategory(a.type)
    const currentBreakdown = breakdown[groupCategory] || new Big(0)

    // 1. All Market Value (in base currency)
    if (new Big(a.market_value || 0).gt(0)) {
      const marketValueBase = new Big(a.market_value).times(rate)
      totalAssets = totalAssets.plus(marketValueBase)
      breakdown[groupCategory] = currentBreakdown.plus(marketValueBase)
    }

    // 2. Cash balance (in base currency)
    const cashBalance = new Big(a.cash_balance || 0)
    const cashBalanceBase = cashBalance.times(rate)

    if (a.classification === 'liability') {
      // Force liability balances to be negative debt
      const debtValueBase = cashBalanceBase.abs().times(-1)
      totalLiabilities = totalLiabilities.plus(debtValueBase)
      const currentBreakdownLiab = breakdown[groupCategory] || new Big(0)
      breakdown[groupCategory] = currentBreakdownLiab.plus(debtValueBase)
    } else {
      // Asset accounts
      if (cashBalance.gte(0)) {
        totalAssets = totalAssets.plus(cashBalanceBase)
      } else {
        // Overdrafts
        const debtValueBase = cashBalanceBase.abs().times(-1)
        totalLiabilities = totalLiabilities.plus(debtValueBase)
      }

      const currentBreakdownAsset = breakdown[groupCategory] || new Big(0)
      breakdown[groupCategory] = currentBreakdownAsset.plus(cashBalanceBase)
    }
  })

  const netWorth = totalAssets.plus(totalLiabilities)
  
  // Convert breakdown values to strings for JSON
  const serializedBreakdown: Record<string, string> = {}
  Object.entries(breakdown).forEach(([k, v]) => {
    serializedBreakdown[k] = v.toFixed(2)
  })

  return upsertSnapshot({
    snapshot_date: snapshotDate,
    assets: totalAssets.toFixed(2),
    liabilities: totalLiabilities.toFixed(2),
    net_worth: netWorth.toFixed(2),
    breakdown_json: JSON.stringify(serializedBreakdown)
  })
}

/**
 * Low-level function to save a snapshot directly.
 */
export async function upsertSnapshot(input: {
  snapshot_date: string,
  assets: string,
  liabilities: string,
  net_worth: string,
  breakdown_json: string
}): Promise<NetWorthSnapshot> {
  const db = useDb()
  const now = new Date().toISOString()

  // Check if a snapshot already exists for this date (to reuse its id on replace)
  const existing = await db.select<{ id: string }>(
    `SELECT id FROM net_worth_snapshots WHERE snapshot_date = ? LIMIT 1`,
    [input.snapshot_date]
  )
  const id = existing[0]?.id ?? uuidv4()

  await db.execute(
    `INSERT OR REPLACE INTO net_worth_snapshots
       (id, snapshot_date, assets, liabilities, net_worth, breakdown_json, created_at, 
        assets_cents, liabilities_cents, net_worth_cents)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 0)`,
    [id, input.snapshot_date, input.assets, input.liabilities, input.net_worth, input.breakdown_json, now]
  )

  return { ...input, id, created_at: now }
}

/**
 * List all snapshots ordered most-recent first.
 */
export async function listNetWorthSnapshots(limit = 24): Promise<NetWorthSnapshot[]> {
  const db = useDb()
  return db.select<NetWorthSnapshot>(
    `SELECT * FROM net_worth_snapshots ORDER BY snapshot_date DESC LIMIT ?`,
    [limit]
  )
}

/**
 * Return the most recent snapshot whose date falls within the current calendar month,
 * or null if none exists.
 */
export async function getThisMonthSnapshot(): Promise<NetWorthSnapshot | null> {
  const db = useDb()
  const firstOfMonth = new Date()
  firstOfMonth.setDate(1)
  const monthStart = firstOfMonth.toISOString().split('T')[0]

  const lastOfMonth = new Date(firstOfMonth.getFullYear(), firstOfMonth.getMonth() + 1, 0)
  const monthEnd = lastOfMonth.toISOString().split('T')[0]

  const rows = await db.select<NetWorthSnapshot>(
    `SELECT * FROM net_worth_snapshots
     WHERE snapshot_date >= ? AND snapshot_date <= ?
     ORDER BY snapshot_date DESC LIMIT 1`,
    [monthStart, monthEnd]
  )
  return rows[0] ?? null
}

/**
 * Delete a snapshot by id.
 */
export async function deleteSnapshot(id: string): Promise<void> {
  const db = useDb()
  await db.execute(`DELETE FROM net_worth_snapshots WHERE id = ?`, [id])
}

/**
 * Clear all snapshots within a date range.
 */
export async function clearSnapshotsInRange(fromDate: string, toDate: string): Promise<void> {
  const db = useDb()
  await db.execute(
    `DELETE FROM net_worth_snapshots WHERE snapshot_date >= ? AND snapshot_date <= ?`,
    [fromDate, toDate]
  )
}
