import { useDb } from '@/composables/useDb'
import { createAccountsRepo, type AccountWithBalance, getBreakdownCategory } from '@/modules/accounts/accountsRepo'
import { createCategoriesRepo } from '@/modules/categories/categoriesRepo'
import Big from 'big.js'
import { usePreferences } from '@/composables/usePreferences'

// ── Types ──────────────────────────────────────────────────────────────────

export type TrendDirection = 'up' | 'down' | 'flat'

export interface KpiCard {
  label: string
  value: string
  previousValue: string | null
  delta: string | null
  trendDirection: TrendDirection
  /** For liabilities: "up" in balance is bad — invert the semantic colour */
  invertTrend: boolean
}

export interface NetWorthPoint {
  date: string            // YYYY-MM-DD
  netWorth: string
  assets: string
  liabilities: string
  breakdown: Record<string, number>
}

export interface AccountSummaryRow {
  id: string
  name: string
  type: string
  classification: string
  currency_code: string
  currentBalance: string
  txnCount: number
}

export interface DashboardInsight {
  id: string
  severity: 'info' | 'warning' | 'success'
  message: string
}

export interface AllocationSlice {
  name: string
  value: number
  color?: string
}

export interface SpendingSlice {
  id: string | null
  name: string
  value: number
  color?: string
}

import { createTransactionsRepo, type Transaction } from '@/modules/transactions/transactionsRepo'

export interface DashboardData {
  kpis: {
    netWorth: KpiCard
    totalAssets: KpiCard
    totalLiabilities: KpiCard
  }
  netWorthHistory: NetWorthPoint[]
  accountSummary: AccountSummaryRow[]
  insights: DashboardInsight[]
  allocation: AllocationSlice[]
  spending: SpendingSlice[]
  recentTransactions: Transaction[]
  ratios: {
    liquidityMonths: number | null
    dtiPercentage: number | null
    riskRatio: number | null
    savingsRate: number | null
  }
}

// ── Helpers ────────────────────────────────────────────────────────────────

function deriveTrend(current: Big, previous: Big | null): TrendDirection {
  if (previous === null) return 'flat'
  if (current.gt(previous)) return 'up'
  if (current.lt(previous)) return 'down'
  return 'flat'
}

function buildKpi(
  label: string,
  current: Big,
  previous: Big | null,
  invertTrend = false
): KpiCard {
  const delta = previous !== null ? current.minus(previous).toFixed(4) : null
  return {
    label,
    value: current.toFixed(4),
    previousValue: previous ? previous.toFixed(4) : null,
    delta,
    trendDirection: deriveTrend(current, previous),
    invertTrend,
  }
}

// ── Service ────────────────────────────────────────────────────────────────

export async function fetchDashboardData(range: number | 'all' | { startDate: string } = 6): Promise<DashboardData> {
  const db = useDb()
  const accountsRepo = createAccountsRepo()
  const { getExchangeRate } = usePreferences()

  // 1. Current account balances (assets and liabilities) converted to base
  const accounts: AccountWithBalance[] = await accountsRepo.listWithBalances(false)

  let totalAssets = new Big(0)
  let totalLiabilities = new Big(0)
  const liveBreakdown: Record<string, number> = {}

  accounts.forEach(a => {
    const rate = new Big(getExchangeRate(a.currency_code))
    
    const groupCategory = getBreakdownCategory(a.type)
    
    // 1. Market Value
    if (new Big(a.market_value || 0).gt(0)) {
      const marketValBase = new Big(a.market_value).times(rate)
      totalAssets = totalAssets.plus(marketValBase)
      liveBreakdown[groupCategory] = (liveBreakdown[groupCategory] || 0) + marketValBase.toNumber()
    }

    // 2. Cash
    const cashVal = new Big(a.cash_balance || 0)
    const cashValBase = cashVal.times(rate)

    if (a.classification === 'liability') {
      const debtValueBase = cashValBase.abs().times(-1)
      totalLiabilities = totalLiabilities.plus(debtValueBase)
      liveBreakdown[groupCategory] = (liveBreakdown[groupCategory] || 0) + debtValueBase.toNumber()
    } else {
      if (cashVal.gte(0)) {
        totalAssets = totalAssets.plus(cashValBase)
      } else {
        const debtValueBase = cashValBase.abs().times(-1)
        totalLiabilities = totalLiabilities.plus(debtValueBase)
      }
      liveBreakdown[groupCategory] = (liveBreakdown[groupCategory] || 0) + cashValBase.toNumber()
    }
  })

  const netWorth = totalAssets.plus(totalLiabilities)

  // 2. Previous net worth from snapshots (last snapshot before this month)
  const thisMonthStart = new Date()
  thisMonthStart.setDate(1)
  const thisMonthStr = thisMonthStart.toISOString().split('T')[0]

  const prevSnapRows = await db.select<{ net_worth: string; assets: string; liabilities: string }>(
    `SELECT net_worth, assets, liabilities
     FROM net_worth_snapshots
     WHERE snapshot_date < ?
     ORDER BY snapshot_date DESC
     LIMIT 1`,
    [thisMonthStr]
  )
  const prevSnap = (prevSnapRows && prevSnapRows[0]) ?? null

  // 3. Net worth history (snapshots + current live point)
  let whereClause = ''
  const queryParams: any[] = []
  
  if (range === 'all') {
    // No where clause
  } else if (typeof range === 'object' && 'startDate' in range) {
    whereClause = 'WHERE snapshot_date >= ?'
    queryParams.push(range.startDate)
  } else {
    const months = range as number
    const startDate = new Date()
    startDate.setMonth(startDate.getMonth() - months)
    whereClause = 'WHERE snapshot_date >= ?'
    queryParams.push(startDate.toISOString().split('T')[0])
  }

  const snapshotRows = (await db.select<{ snapshot_date: string; net_worth: string; assets: string; liabilities: string; breakdown_json: string | null }>(
    `SELECT snapshot_date, net_worth, assets, liabilities, breakdown_json
     FROM net_worth_snapshots
     ${whereClause}
     ORDER BY snapshot_date ASC
     LIMIT 1000`,
    queryParams
  )) || []

  const netWorthHistory: NetWorthPoint[] = snapshotRows.map(r => {
    let breakdownBase: Record<string, number> = {}
    if (r.breakdown_json) {
      try {
        const parsed = JSON.parse(r.breakdown_json)
        // Ensure all values are numbers (snapshots store them as strings)
        Object.entries(parsed).forEach(([k, v]) => {
          breakdownBase[k] = Number(v)
        })
      } catch (e) {
        console.error('Failed to parse breakdown JSON', e)
      }
    } else {
      // Fallback for legacy snapshots
      breakdownBase = {
        'Assets': new Big(r.assets || 0).toNumber(),
        'Liabilities': new Big(r.liabilities || 0).toNumber()
      }
    }
    return {
      date: r.snapshot_date,
      netWorth: r.net_worth,
      assets: r.assets,
      liabilities: r.liabilities,
      breakdown: breakdownBase,
    }
  })

  // Always append a "Today" point using live data if it's not already snapshotted today
  const todayStr = new Date().toISOString().split('T')[0]
  const hasTodaySnapshot = netWorthHistory.some(p => p.date === todayStr)

  if (!hasTodaySnapshot) {
    netWorthHistory.push({
      date: todayStr,
      netWorth: netWorth.toFixed(4),
      assets: totalAssets.toFixed(4),
      liabilities: totalLiabilities.toFixed(4),
      breakdown: liveBreakdown,
    })
  }

  // 4. KPI cards
  const kpis = {
    netWorth: buildKpi('dashboard.net_worth', netWorth, prevSnap?.net_worth ? new Big(prevSnap.net_worth) : null),
    totalAssets: buildKpi('dashboard.total_assets', totalAssets, prevSnap?.assets ? new Big(prevSnap.assets) : null),
    totalLiabilities: buildKpi('dashboard.total_liabilities', totalLiabilities.abs(), prevSnap?.liabilities ? new Big(prevSnap.liabilities).abs() : null, true),
  }

  // 5. Account summary list
  const accountSummary: AccountSummaryRow[] = accounts.map(a => ({
    id: a.id,
    name: a.name,
    type: a.type,
    classification: a.classification,
    currency_code: a.currency_code,
    currentBalance: a.current_balance,
    txnCount: a.txn_count,
  }))

  // 6. Insights
  const insights: DashboardInsight[] = []

  const negativeCashAccount = accounts.find(
    a => (a.type === 'checking' || a.type === 'savings' || a.type === 'cash') && new Big(a.current_balance).lt(0)
  )
  if (negativeCashAccount) {
    insights.push({
      id: 'negative-cash',
      severity: 'warning',
      message: `dashboard.insights.negative_balance|{"name":"${negativeCashAccount.name}"}`,
    })
  }

  if (kpis.netWorth.trendDirection === 'up' && kpis.netWorth.delta !== null) {
    insights.push({
      id: 'nw-up',
      severity: 'success',
      message: 'dashboard.insights.nw_up',
    })
  } else if (kpis.netWorth.trendDirection === 'down') {
    insights.push({
      id: 'nw-down',
      severity: 'warning',
      message: 'dashboard.insights.nw_down',
    })
  } else {
    insights.push({
      id: 'nw-flat',
      severity: 'info',
      message: 'dashboard.insights.nw_flat',
    })
  }

  const highDebtAccounts = accounts.filter(a => a.classification === 'liability' && new Big(a.current_balance).abs().gt(5000)) 
  if (highDebtAccounts.length > 0) {
    insights.push({
      id: 'high-debt',
      severity: 'warning',
      message: `dashboard.insights.high_debt|{"count":${highDebtAccounts.length},"amount":"$5,000"}`,
    })
  } else {
    insights.push({
      id: 'healthy-debt',
      severity: 'info',
      message: 'dashboard.insights.healthy_debt',
    })
  }

  // keep at most 3 insights

  // 7. Investment Allocation — asset accounts grouped by type
  const ALLOCATION_COLORS: Record<string, string> = {
    checking:   '#4096ff',
    savings:    '#52c41a',
    investment: '#722ed1',
    property:   '#ad4e00',
    cash:       '#13c2c2',
    crypto:     '#faad14',
    vehicle:    '#eb2f96',
  }
  const allocationMap: Record<string, number> = {}
  accounts
    .filter(a => a.classification !== 'liability')
    .forEach(a => {
      const rate = new Big(getExchangeRate(a.currency_code))
      const bal = new Big(a.current_balance || 0).times(rate)
      if (bal.gt(0)) {
        const label = `accounts.types.${a.type}`
        allocationMap[label] = (allocationMap[label] || 0) + bal.toNumber()
      }
    })
  const allocation: AllocationSlice[] = Object.entries(allocationMap)
    .sort((a, b) => b[1] - a[1])
    .map(([name, value]) => ({
      name,
      value: Math.round(value * 100) / 100,
      color: ALLOCATION_COLORS[name.replace('accounts.types.', '').toLowerCase()],
    }))

  // 8. Spending by Category — last 30 days expense transactions
  const categoriesRepo = createCategoriesRepo()
  const allCategories = await categoriesRepo.list()
  const categoryMap = new Map(allCategories.map(c => [c.id, c]))

  const thirtyDaysAgo = new Date()
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
  const thirtyDaysAgoStr = thirtyDaysAgo.toISOString().split('T')[0]

  const spendingRows = await db.select<{ category_id: string | null; total: string }>(
    `SELECT category_id, printf('%.4f', SUM(ABS(CAST(amount AS REAL)))) AS total
     FROM transactions
     WHERE type = 'expense'
       AND status != 'void'
       AND category_id != 'cat-sys-split'
       AND occurred_on >= ?
     GROUP BY category_id
     ORDER BY SUM(ABS(CAST(amount AS REAL))) DESC`,
    [thirtyDaysAgoStr]
  ) || []

  const SPENDING_COLORS = [
    '#4096ff', '#52c41a', '#722ed1', '#faad14', '#f5222d',
    '#13c2c2', '#eb2f96', '#ad4e00', '#fa8c16', '#a0d911',
  ]
  const spending: SpendingSlice[] = spendingRows.map((row, i) => {
    const cat = row.category_id ? categoryMap.get(row.category_id) : null
    const name = cat?.name ?? 'dashboard.spending.uncategorised'
    const color = cat?.color ?? SPENDING_COLORS[i % SPENDING_COLORS.length]
    return { 
      id: row.category_id, 
      name, 
      value: Math.round(parseFloat(row.total) * 100) / 100, 
      color 
    }
  })

  // 9. Recent Transactions
  const txnRepo = createTransactionsRepo()
  const recentTransactions = await txnRepo.list({ limit: 10 })

  // 10. Financial Health Ratios (Last 6 Months Average)
  const sixMonthsAgo = new Date()
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6)
  const sixMonthsAgoStr = sixMonthsAgo.toISOString().split('T')[0]

  const ratioData = await db.select<{ type: string; total: string }>(
    `SELECT type, SUM(ABS(CAST(amount AS REAL))) AS total
     FROM transactions
     WHERE status != 'void'
       AND category_id != 'cat-sys-split'
       AND occurred_on >= ?
       AND type IN ('expense', 'income', 'loan_payment')
     GROUP BY type`,
    [sixMonthsAgoStr]
  ) || []

  const ratioMap: Record<string, Big> = {}
  ratioData.forEach(r => { ratioMap[r.type] = new Big(r.total) })

  const avgMonthlyExpense = (ratioMap['expense'] || new Big(0)).div(6)
  const avgMonthlyIncome = (ratioMap['income'] || new Big(0)).div(6)
  const avgMonthlyDebt = (ratioMap['loan_payment'] || new Big(0)).div(6)

  // Total Liquid Assets (Checking + Savings + Cash)
  let totalLiquidAssets = new Big(0)
  accounts.forEach(a => {
    if (['checking', 'savings', 'cash'].includes(a.type.toLowerCase())) {
      const rate = new Big(getExchangeRate(a.currency_code))
      const bal = new Big(a.current_balance || 0).times(rate)
      if (bal.gt(0)) totalLiquidAssets = totalLiquidAssets.plus(bal)
    }
  })

  const liquidityMonths = avgMonthlyExpense.gt(0) 
    ? parseFloat(totalLiquidAssets.div(avgMonthlyExpense).toFixed(1))
    : null

  const dtiPercentage = avgMonthlyIncome.gt(0)
    ? parseFloat(avgMonthlyDebt.div(avgMonthlyIncome).times(100).toFixed(1))
    : null

  // Risk Appetite (Investment + Crypto) / Total Assets
  let riskAssets = new Big(0)
  accounts.forEach(a => {
    if (['investment', 'crypto'].includes(a.type.toLowerCase())) {
      const rate = new Big(getExchangeRate(a.currency_code))
      const bal = new Big(a.current_balance || 0).times(rate)
      if (bal.gt(0)) riskAssets = riskAssets.plus(bal)
    }
  })

  const riskRatio = totalAssets.gt(0)
    ? parseFloat(riskAssets.div(totalAssets).times(100).toFixed(1))
    : null

  const savingsRate = avgMonthlyIncome.gt(0)
    ? parseFloat(avgMonthlyIncome.minus(avgMonthlyExpense).minus(avgMonthlyDebt).div(avgMonthlyIncome).times(100).toFixed(1))
    : null

  return {
    kpis,
    netWorthHistory,
    accountSummary,
    insights: insights.slice(0, 3),
    allocation,
    spending,
    recentTransactions,
    ratios: {
      liquidityMonths,
      dtiPercentage,
      riskRatio,
      savingsRate
    }
  }
}
