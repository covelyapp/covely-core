import { useDb } from '@/composables/useDb'
import { upsertSnapshot, clearSnapshotsInRange } from './netWorthSnapshotService'
import { getBreakdownCategory } from '@/modules/accounts/accountsRepo'
import Big from 'big.js'

/**
 * Rebuilds net worth snapshots for every Monday going back the specified number of months.
 * This reconstructs your financial history based on your transaction records.
 */
export async function rebuildWeeklySnapshots(months: number): Promise<number> {
  const db = useDb()
  
  // 1. Identify all Mondays in the range
  const targetDates: string[] = []
  
  // Move to the most recent Monday (or today if it's Monday)
  const current = new Date()
  const day = current.getDay() // 0=Sun, 1=Mon...
  
  // If today is Monday(1), diff=0. If Tuesday(2), diff=-1. If Sunday(0), diff=-6.
  const diffToMonday = (day === 0 ? -6 : 1) - day
  current.setDate(current.getDate() + diffToMonday)
  current.setHours(12, 0, 0, 0)
  
  const oldestDate = new Date()
  oldestDate.setMonth(oldestDate.getMonth() - months)
  const oldestDateStr = oldestDate.toISOString().split('T')[0]
  const newestDateStr = new Date().toISOString().split('T')[0]

  // Clear existing snapshots in this range first to prevent stale daily snapshots 
  // from cluttering the weekly chart
  await clearSnapshotsInRange(oldestDateStr, newestDateStr)
  
  while (current >= oldestDate) {
    const dateStr = current.toISOString().split('T')[0]
    targetDates.push(dateStr)
    current.setDate(current.getDate() - 7) // Go back one week
  }

  let snapshotsCreated = 0

  // 2. For each date, calculate the balance of all accounts on that day
  for (const date of targetDates) {
    /**
     * Efficiently calculate the balance for every account on a specific date.
     * We sum the opening balance + all non-void transactions up to that date.
     */
    const rows = await db.select<{ 
      type: string, 
      classification: string, 
      opening_balance: string,
      net_amount: string | null,
      net_cash: string | null,
      market_value: string | null
    }>(`
      SELECT 
          a.type,
          a.classification,
          a.opening_balance,
          tx.net_amount,
          itx.net_cash,
          holdings.market_value
      FROM accounts a
      LEFT JOIN (
          SELECT account_id, SUM(
            CASE 
              WHEN t.type = 'expense' THEN -ABS(CAST(t.amount AS REAL))
              WHEN t.type IN ('income', 'loan_payment') THEN ABS(CAST(t.amount AS REAL))
              ELSE CAST(t.amount AS REAL)
            END
          ) as net_amount
          FROM transactions t
          JOIN accounts a2 ON t.account_id = a2.id
          WHERE t.occurred_on <= ? AND t.status != 'void' AND t.parent_id IS NULL
          AND (a2.opening_balance_date IS NULL OR t.occurred_on >= a2.opening_balance_date)
          GROUP BY t.account_id
      ) tx ON tx.account_id = a.id
      LEFT JOIN (
          SELECT it.account_id, SUM(CAST(it.amount AS REAL)) as net_cash
          FROM investment_transactions it
          JOIN accounts a2 ON it.account_id = a2.id
          WHERE it.occurred_on <= ?
          AND (a2.opening_balance_date IS NULL OR it.occurred_on >= a2.opening_balance_date)
          GROUP BY it.account_id
      ) itx ON itx.account_id = a.id
      LEFT JOIN (
          SELECT h.account_id, SUM(h.units * COALESCE((
            SELECT p.price FROM (
              SELECT price, as_of_date, created_at FROM security_prices sp WHERE sp.security_id = h.security_id AND sp.as_of_date <= ?
              UNION ALL
              SELECT price, occurred_on as as_of_date, created_at FROM investment_transactions it WHERE it.security_id = h.security_id AND it.price IS NOT NULL AND it.occurred_on <= ?
            ) p 
            ORDER BY p.as_of_date DESC, p.created_at DESC LIMIT 1
          ), 0)) as market_value
          FROM (
              SELECT h_inner.account_id, h_inner.security_id, SUM(CASE WHEN h_inner.type = 'sell' THEN -h_inner.units ELSE h_inner.units END) as units
              FROM investment_transactions h_inner
              JOIN accounts a3 ON h_inner.account_id = a3.id
              WHERE h_inner.occurred_on <= ? AND h_inner.security_id IS NOT NULL 
              AND (a3.opening_balance_date IS NULL OR h_inner.occurred_on >= a3.opening_balance_date)
              GROUP BY h_inner.account_id, h_inner.security_id
          ) h
          WHERE h.units > 0
          GROUP BY h.account_id
      ) holdings ON holdings.account_id = a.id
      WHERE a.is_archived = 0 AND (a.opening_balance_date IS NULL OR a.opening_balance_date <= ?)
    `, [date, date, date, date, date, date])

    if (rows.length === 0) continue

    let totalAssets = new Big(0)
    let totalLiabilities = new Big(0)
    const breakdown: Record<string, string> = {}

    rows.forEach(r => {
      // Calculate cash balance
      const signMultiplier = r.classification === 'liability' ? -1 : 1
      const cashBalance = new Big(r.opening_balance || '0')
        .plus(new Big(r.net_amount || '0').times(signMultiplier))
        .plus(new Big(r.net_cash || '0').times(signMultiplier))
      
      const marketValue = new Big(r.market_value || '0')

      const groupCategory = getBreakdownCategory(r.type)
      const currentBreakdown = new Big(breakdown[groupCategory] || '0')

      // 1. All Market Value is an Asset
      if (marketValue.gt(0)) {
        totalAssets = totalAssets.plus(marketValue)
        breakdown[groupCategory] = currentBreakdown.plus(marketValue).toString()
      }

      // 2. Cash depends on classification
      if (r.classification === 'liability') {
        // Force liability balances to be negative debt (e.g. Loans, Credit Cards)
        const debtValue = cashBalance.abs().times(-1)
        totalLiabilities = totalLiabilities.plus(debtValue)
        const currentBreakdownLiab = new Big(breakdown[groupCategory] || '0')
        breakdown[groupCategory] = currentBreakdownLiab.plus(debtValue).toString()
      } else {
        if (cashBalance.gte(0)) {
          totalAssets = totalAssets.plus(cashBalance)
        } else {
          // Overdrafts / negative cash in an asset account are liabilities
          const debtValue = cashBalance.abs().times(-1)
          totalLiabilities = totalLiabilities.plus(debtValue)
        }
        const currentBreakdownAsset = new Big(breakdown[groupCategory] || '0')
        breakdown[groupCategory] = currentBreakdownAsset.plus(cashBalance).toFixed(2)
      }
    })

    await upsertSnapshot({
      snapshot_date: date,
      assets: totalAssets.toFixed(2),
      liabilities: totalLiabilities.toFixed(2),
      net_worth: totalAssets.plus(totalLiabilities).toFixed(2),
      breakdown_json: JSON.stringify(breakdown)
    })
    
    snapshotsCreated++
  }

  return snapshotsCreated
}
