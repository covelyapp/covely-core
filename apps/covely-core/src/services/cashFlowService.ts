import { useDb } from '@/composables/useDb'
import Big from 'big.js'

export interface SankeyNode {
  name: string
  itemStyle?: {
    color?: string
  }
}

export interface SankeyLink {
  source: string
  target: string
  value: number
}

export interface CashFlowData {
  nodes: SankeyNode[]
  links: SankeyLink[]
  summary: {
    totalInflow: number
    totalOutflow: number
    surplus: number
  }
}

export async function generateCashFlowData(filters: {
  fromDate: string
  toDate: string
  accountId?: string
}): Promise<CashFlowData> {
  const db = useDb()

  // ── Build filters ──────────────────────────────────────────────────────────
  const conditions = [
    `(
      (t.type IN ('income', 'adjustment'))
      OR (t.type = 'expense' AND NOT EXISTS (SELECT 1 FROM accounts a WHERE a.id = t.account_id AND a.type = 'loan'))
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

  const where = conditions.join(' AND ')

  // ── Grouped Aggregation ───────────────────────────────────────────────────
  // We query all category-based flows in one go
  const rows = await db.select<{
    category_name: string | null
    type: 'income' | 'expense' | 'adjustment' | 'loan_payment' | 'transfer'
    total: string
  }>(
    `SELECT
       c.name AS category_name,
       t.type,
       a.type AS account_type,
       SUM(CAST(t.amount AS REAL)) AS total
     FROM transactions t
     LEFT JOIN categories c ON c.id = t.category_id
     JOIN accounts a ON a.id = t.account_id
     WHERE ${where}
     GROUP BY t.category_id, t.type, a.type
     ORDER BY ABS(SUM(CAST(t.amount AS REAL))) DESC`,
    params
  )

  const inflowBuckets: Record<string, Big> = {}
  const outflowBuckets: Record<string, Big> = {}
  
  let totalInflow = new Big(0)
  let totalOutflow = new Big(0)

  for (const row of rows) {
    const amount = new Big(row.total || '0')
    let name = row.category_name || 'Uncategorized'
    
    // Virtual category logic
    if (!row.category_name) {
      if (row.type === 'loan_payment' || row.type === 'transfer') {
        name = 'Loan Payment'
      } else if (row.type === 'expense' && (row as any).account_type === 'loan') {
        name = 'Interest'
      }
    }

    if (row.type === 'income') {
      const absAmount = amount.abs()
      inflowBuckets[name] = (inflowBuckets[name] || new Big(0)).add(absAmount)
      totalInflow = totalInflow.add(absAmount)
    } else if (row.type === 'expense' || row.type === 'loan_payment' || row.type === 'transfer') {
      const absAmount = amount.abs()
      outflowBuckets[name] = (outflowBuckets[name] || new Big(0)).add(absAmount)
      totalOutflow = totalOutflow.add(absAmount)
    } else if (row.type === 'adjustment') {
      if (amount.gt(0)) {
        inflowBuckets[name] = (inflowBuckets[name] || new Big(0)).add(amount)
        totalInflow = totalInflow.add(amount)
      } else if (amount.lt(0)) {
        const absAmt = amount.abs()
        outflowBuckets[name] = (outflowBuckets[name] || new Big(0)).add(absAmt)
        totalOutflow = totalOutflow.add(absAmt)
      }
    }
  }

  // ── Build Nodes & Links ───────────────────────────────────────────────────
  // We use suffixes to ensure inflow and outflow nodes are unique even if they share a category name.
  // This prevents circular dependencies (Category -> Cash Flow -> Category) which Sankey (a DAG) doesn't allow.
  const nodes: SankeyNode[] = [{ name: 'Cash Flow' }]
  const links: SankeyLink[] = []

  // Add Inflow sources (Left)
  for (const [name, amount] of Object.entries(inflowBuckets)) {
    if (amount.gt(0)) {
      const uniqueName = `${name} [IN]`
      nodes.push({ name: uniqueName })
      links.push({
        source: uniqueName,
        target: 'Cash Flow',
        value: amount.toNumber()
      })
    }
  }

  // Add Outflow destinations (Right)
  for (const [name, amount] of Object.entries(outflowBuckets)) {
    if (amount.gt(0)) {
      const uniqueName = `${name} [OUT]`
      nodes.push({ name: uniqueName })
      links.push({
        source: 'Cash Flow',
        target: uniqueName,
        value: amount.toNumber()
      })
    }
  }

  // Surplus calculation
  const surplus = totalInflow.minus(totalOutflow)
  if (surplus.gt(0)) {
    const uniqueName = 'Surplus [OUT]'
    nodes.push({ name: uniqueName })
    links.push({
      source: 'Cash Flow',
      target: uniqueName,
      value: surplus.toNumber()
    })
  }

  return {
    nodes,
    links,
    summary: {
      totalInflow: totalInflow.toNumber(),
      totalOutflow: totalOutflow.toNumber(),
      surplus: surplus.toNumber()
    }
  }
}
