import { useDb } from '@/composables/useDb'
import Big from 'big.js'
import { 
  parseISO, 
  addMonths, 
  format, 
  isAfter, 
  startOfMonth 
} from 'date-fns'

// ── Interfaces ────────────────────────────────────────────────────────────────

export interface SpendingReportFilters {
  fromDate: string   // YYYY-MM-DD
  toDate: string     // YYYY-MM-DD
  accountId?: string
}

export interface SummaryTotals {
  income: string
  expense: string
  repayments: string
  netCashFlow: string
  savingsRatePct: number | null   // (Income - Expense) / Income
}

export interface CategoryBreakdownRow {
  categoryId: string | null
  categoryName: string
  categoryColor: string | null
  categoryIcon: string | null
  kind: 'income' | 'expense' | 'repayment'
  total: string
  txnCount: number
  pctOfSection: number   // 0–100
  transactionType?: string // for virtual categories
}

export interface MonthlyBreakdownRow {
  month: string   // YYYY-MM
  income: string
  expense: string
  repayments: string
  net: string
}

export interface TransactionExportRow {
  date: string
  description: string
  accountName: string
  type: string
  categoryName: string
  amount: string
}

export interface CategoryTransactionDetail {
  id: string
  occurred_on: string
  description: string | null
  merchant_name: string | null
  account_name: string
  amount: string
}

export interface SpendingReport {
  filters: SpendingReportFilters
  summary: SummaryTotals
  incomeCategories: CategoryBreakdownRow[]
  expenseCategories: CategoryBreakdownRow[]
  repaymentCategories: CategoryBreakdownRow[]
  monthly: MonthlyBreakdownRow[]
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function buildWhereClause(filters: SpendingReportFilters): { sql: string; params: unknown[] } {
  const conditions = [
    `(
      t.type IN ('income', 'expense') 
      OR (
        t.type = 'loan_payment' 
        AND (
          CAST(t.amount AS REAL) < 0 
          OR (
            CAST(t.amount AS REAL) > 0 
            AND EXISTS (SELECT 1 FROM accounts a WHERE a.id = t.account_id AND a.type = 'loan')
            AND t.transfer_group_id IS NULL
          )
        )
      )
      OR (
        t.type = 'transfer' 
        AND CAST(t.amount AS REAL) < 0
        AND EXISTS (
          SELECT 1 FROM transactions t2
          JOIN accounts a2 ON a2.id = t2.account_id
          WHERE t2.transfer_group_id = t.transfer_group_id
          AND t2.id != t.id
          AND a2.type = 'loan'
        )
      )
    )`,
    `t.status != 'void'`,
    `(t.category_id IS NULL OR t.category_id != 'cat-sys-split')`,
    `(t.category_id IS NULL OR t.category_id NOT IN (SELECT id FROM categories WHERE is_excluded_from_reports = 1))`,
    `t.occurred_on >= ?`,
    `t.occurred_on <= ?`,
  ]
  const params: unknown[] = [filters.fromDate, filters.toDate]
  if (filters.accountId) {
    conditions.push(`t.account_id = ?`)
    params.push(filters.accountId)
  }
  return { sql: conditions.join(' AND '), params }
}

/**
 * Fills in missing months in a monthly data set based on a start and end date.
 */
function fillMonthlyGaps(
  sparseData: MonthlyBreakdownRow[],
  startDateStr: string,
  endDateStr: string
): MonthlyBreakdownRow[] {
  const result: MonthlyBreakdownRow[] = []
  
  // We want to generate all months in the range [start, end]
  // Note: Date strings are YYYY-MM-DD
  let current = startOfMonth(parseISO(startDateStr))
  const end = startOfMonth(parseISO(endDateStr))
  
  const dataMap = new Map(sparseData.map(d => [d.month, d]))
  
  // Guard against infinite loops or invalid ranges
  let iterations = 0
  const MAX_MONTHS = 1200 // 100 years safeguard

  while (!isAfter(current, end) && iterations < MAX_MONTHS) {
    const monthKey = format(current, 'yyyy-MM')
    
    if (dataMap.has(monthKey)) {
      result.push(dataMap.get(monthKey)!)
    } else {
      result.push({
        month: monthKey,
        income: '0',
        expense: '0',
        repayments: '0',
        net: '0'
      })
    }
    
    current = addMonths(current, 1)
    iterations++
  }
  
  return result
}

// ── Queries ───────────────────────────────────────────────────────────────────

async function totalsQuery(
  db: ReturnType<typeof useDb>,
  filters: SpendingReportFilters
): Promise<SummaryTotals> {
  const { sql: where, params } = buildWhereClause(filters)

  const rows = await db.select<{ income: string; general_expense: string; interest: string; repayments: string }>(
    `SELECT
       COALESCE(SUM(CASE WHEN t.type = 'income' THEN ABS(CAST(t.amount AS REAL)) ELSE 0 END), 0) AS income,
       COALESCE(SUM(CASE WHEN t.type = 'expense' AND NOT EXISTS (SELECT 1 FROM accounts a WHERE a.id = t.account_id AND a.type = 'loan') THEN ABS(CAST(t.amount AS REAL)) ELSE 0 END), 0) AS general_expense,
       COALESCE(SUM(CASE WHEN t.type = 'expense' AND EXISTS (SELECT 1 FROM accounts a WHERE a.id = t.account_id AND a.type = 'loan') THEN ABS(CAST(t.amount AS REAL)) ELSE 0 END), 0) AS interest,
       COALESCE(SUM(CASE WHEN t.type = 'loan_payment' THEN ABS(CAST(t.amount AS REAL)) ELSE 0 END), 0) AS repayments
     FROM transactions t
     WHERE ${where}`,
    params
  )

  const incomeBig = new Big(rows[0]?.income || '0')
  const generalExpenseBig = new Big(rows[0]?.general_expense || '0')
  const interestBig = new Big(rows[0]?.interest || '0')
  const repaymentsBig = new Big(rows[0]?.repayments || '0')
  
  // Total Expenses for summary display (includes interest)
  const totalExpenseBig = generalExpenseBig.add(interestBig)
  
  // Net Cash Flow = Income - General Expenses - Repayments
  // (We don't count interest here because it's usually part of the repayment outflow 
  // or a non-cash addition to debt that didn't leave the checking account yet)
  const netCashFlowBig = incomeBig.minus(generalExpenseBig).minus(repaymentsBig)
  
  let savingsRatePct: number | null = null
  if (incomeBig.gt(0)) {
    // Savings Rate = (Income - All Expenses) / Income
    // (Interest is a true expense that reduces net worth)
    savingsRatePct = parseFloat(incomeBig.minus(totalExpenseBig).div(incomeBig).times(100).toFixed(2))
    savingsRatePct = Math.max(0, Math.min(100, savingsRatePct))
  }

  return { 
    income: incomeBig.toString(), 
    expense: totalExpenseBig.toString(), 
    repayments: repaymentsBig.toString(),
    netCashFlow: netCashFlowBig.toString(), 
    savingsRatePct 
  }
}

async function categoryBreakdownQuery(
  db: ReturnType<typeof useDb>,
  filters: SpendingReportFilters,
  kind: 'income' | 'expense' | 'repayment',
  sectionTotal: string
): Promise<CategoryBreakdownRow[]> {
  const { sql: where, params } = buildWhereClause(filters)
  
  let typeFilter = ''
  if (kind === 'income') {
    typeFilter = `t.type = 'income'`
  } else if (kind === 'expense') {
    typeFilter = `t.type = 'expense'`
  } else {
    typeFilter = `t.type = 'loan_payment'`
  }
  const sectionTotalBig = new Big(sectionTotal || '0')

  const rows = await db.select<{
    category_id: string | null
    category_name: string | null
    category_color: string | null
    category_icon: string | null
    type: string
    account_type: string
    total: string
    txn_count: number
  }>(
    `SELECT
       t.category_id,
       c.name  AS category_name,
       c.color AS category_color,
       c.icon  AS category_icon,
       t.type,
       a.type  AS account_type,
       SUM(ABS(CAST(t.amount AS REAL))) AS total,
       COUNT(*) AS txn_count
     FROM transactions t
     LEFT JOIN categories c ON c.id = t.category_id
     JOIN accounts a ON a.id = t.account_id
     WHERE ${where} AND ${typeFilter}
     GROUP BY t.category_id, t.type, a.type
     ORDER BY total DESC`,
    params
  ) || []

  return rows.map(r => {
    const totalBig = new Big(r.total || '0')
    const pctOfSection = sectionTotalBig.gt(0) 
    ? parseFloat(totalBig.div(sectionTotalBig).times(100).toFixed(2))
    : 0

    let categoryName = r.category_name ?? 'Uncategorised'
    const transactionType = r.type

    if (!r.category_name) {
      if (r.type === 'loan_payment' || r.type === 'transfer') {
        categoryName = 'Loan Payment'
      } else if (r.type === 'expense' && r.account_type === 'loan') {
        categoryName = 'Interest'
      }
    }

    return {
      categoryId: r.category_id,
      categoryName,
      categoryColor: r.category_color,
      categoryIcon: r.category_icon,
      kind,
      total: totalBig.toString(),
      txnCount: r.txn_count,
      pctOfSection,
      transactionType
    }
  })
}

async function monthlyBreakdownQuery(
  db: ReturnType<typeof useDb>,
  filters: SpendingReportFilters
): Promise<MonthlyBreakdownRow[]> {
  const { sql: where, params } = buildWhereClause(filters)

  const rows = await db.select<{
    month: string
    income: string
    general_expense: string
    interest: string
    repayments: string
  }>(
    `SELECT
       strftime('%Y-%m', t.occurred_on) AS month,
       COALESCE(SUM(CASE WHEN t.type = 'income' THEN ABS(CAST(t.amount AS REAL)) ELSE 0 END), 0) AS income,
       COALESCE(SUM(CASE WHEN t.type = 'expense' AND NOT EXISTS (SELECT 1 FROM accounts a WHERE a.id = t.account_id AND a.type = 'loan') THEN ABS(CAST(t.amount AS REAL)) ELSE 0 END), 0) AS general_expense,
       COALESCE(SUM(CASE WHEN t.type = 'expense' AND EXISTS (SELECT 1 FROM accounts a WHERE a.id = t.account_id AND a.type = 'loan') THEN ABS(CAST(t.amount AS REAL)) ELSE 0 END), 0) AS interest,
       COALESCE(SUM(CASE WHEN t.type = 'loan_payment' THEN ABS(CAST(t.amount AS REAL)) ELSE 0 END), 0) AS repayments
     FROM transactions t
     WHERE ${where}
     GROUP BY month
     ORDER BY month ASC`,
    params
  ) || []

  const sparseResults = rows.map(r => {
    const incomeBig = new Big(r.income || '0')
    const generalExpenseBig = new Big(r.general_expense || '0')
    const interestBig = new Big(r.interest || '0')
    const repaymentsBig = new Big(r.repayments || '0')
    
    return {
      month: r.month,
      income: incomeBig.toString(),
      expense: generalExpenseBig.add(interestBig).toString(),
      repayments: repaymentsBig.toString(),
      net: incomeBig.minus(generalExpenseBig).minus(repaymentsBig).toString(),
    }
  })

  // Fill in missing months based on filters
  return fillMonthlyGaps(sparseResults, filters.fromDate, filters.toDate)
}

// ── Public API ────────────────────────────────────────────────────────────────

export async function generateSpendingReport(filters: SpendingReportFilters): Promise<SpendingReport> {
  const db = useDb()

  const summary = await totalsQuery(db, filters)
  const [incomeCategories, expenseCategories, repaymentCategories, monthly] = await Promise.all([
    categoryBreakdownQuery(db, filters, 'income', summary.income),
    categoryBreakdownQuery(db, filters, 'expense', summary.expense),
    categoryBreakdownQuery(db, filters, 'repayment', summary.repayments),
    monthlyBreakdownQuery(db, filters),
  ])

  return { filters, summary, incomeCategories, expenseCategories, repaymentCategories, monthly }
}

export async function exportTransactionsToCsv(filters: SpendingReportFilters): Promise<string> {
  const db = useDb()
  const { sql: where, params } = buildWhereClause(filters)

  const rows = await db.select<{
    occurred_on: string
    description: string | null
    account_name: string
    account_type: string
    type: string
    category_name: string | null
    amount: string
  }>(
    `SELECT
       t.occurred_on,
       t.description,
       a.name AS account_name,
       a.type AS account_type,
       t.type,
       c.name AS category_name,
       t.amount
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     LEFT JOIN categories c ON c.id = t.category_id
     WHERE ${where}
     ORDER BY t.occurred_on ASC, t.created_at ASC`,
    params
  ) || []

  const header = 'Date,Description,Account,Type,Category,Amount\n'
  const body = rows
    .map(r => {
      const amount = new Big(r.amount || '0').toFixed(2)
      const desc = (r.description ?? '').replace(/,/g, ' ')
      const account = r.account_name.replace(/,/g, ' ')
      
      let cat = r.category_name ?? 'Uncategorised'
      if (!r.category_name) {
        if (r.type === 'loan_payment' || r.type === 'transfer') {
          cat = 'Loan Payment'
        } else if (r.type === 'expense' && r.account_type === 'loan') {
          cat = 'Interest'
        }
      }
      cat = cat.replace(/,/g, ' ')
      
      return `${r.occurred_on},"${desc}","${account}",${r.type},"${cat}",${amount}`
    })
    .join('\n')

  return header + body
}

export async function getCategoryTransactions(
  filters: SpendingReportFilters,
  categoryId: string | null,
  kind: 'income' | 'expense' | 'repayment',
  transactionType?: string
): Promise<CategoryTransactionDetail[]> {
  const db = useDb()
  const { sql: where, params: baseParams } = buildWhereClause(filters)
  
  let typeFilter = ''
  if (kind === 'income') {
    typeFilter = `t.type = 'income'`
  } else if (kind === 'expense') {
    typeFilter = `t.type = 'expense'`
  } else {
    typeFilter = `t.type = 'loan_payment'`
  }

  const queryParams = [...baseParams]

  if (transactionType) {
    typeFilter = `t.type = ?`
    queryParams.push(transactionType)
  }

  let categoryCondition = `t.category_id = ?`
  if (categoryId === null) {
    categoryCondition = `t.category_id IS NULL`
  } else {
    queryParams.push(categoryId)
  }

  const rows = await db.select<CategoryTransactionDetail>(`
    SELECT 
      t.id, 
      t.occurred_on, 
      t.description, 
      t.merchant_name, 
      a.name AS account_name, 
      t.amount
    FROM transactions t
    JOIN accounts a ON a.id = t.account_id
    WHERE ${where} AND ${typeFilter} AND ${categoryCondition}
    ORDER BY t.occurred_on DESC, t.created_at DESC
  `, queryParams)

  return rows
}
