import { useDb } from '@/composables/useDb'
import { v4 as uuidv4 } from 'uuid'
import Big from 'big.js'

export type AccountType =
  | 'checking'
  | 'savings'
  | 'credit_card'
  | 'loan'
  | 'investment'
  | 'property'
  | 'crypto'
  | 'vehicle'
  | 'cash'
  | 'other'

/**
 * Returns a standardized category key for use in net worth breakdowns.
 * This ensures that 'other' or unknown types are grouped into 'cash' for assets,
 * while liabilities keep their original type (credit_card, loan).
 */
export function getBreakdownCategory(type: string): string {
  const assetsWithSpecialCategories = [
    'checking', 'savings', 'cash', 'property', 
    'investment', 'crypto', 'vehicle'
  ]
  if (assetsWithSpecialCategories.includes(type)) return type
  
  const liabilities = ['credit_card', 'loan']
  if (liabilities.includes(type)) return type

  return 'cash' // Default for 'other' or unknown asset types
}

export type AccountClassification = 'asset' | 'liability'

export interface Account {
  id: string
  name: string
  type: AccountType
  classification: AccountClassification
  currency_code: string
  opening_balance: string
  opening_balance_date: string | null
  interest_rate: string | null
  rate_type: 'fixed' | 'variable' | null
  term_months: number | null
  original_balance: string | null
  institution_name: string | null
  notes: string | null
  is_archived: number
  created_at: string
  updated_at: string
}

/** Account with current_balance computed from opening balance + transactions */
export interface AccountWithBalance extends Account {
  current_balance: string
  cash_balance: string
  market_value: string
  txn_count: number
}

export interface CreateAccountInput {
  name: string
  type: AccountType
  classification: AccountClassification
  currency_code?: string
  opening_balance?: string
  opening_balance_date?: string | null
  interest_rate?: string | null
  rate_type?: 'fixed' | 'variable' | null
  term_months?: number | null
  original_balance?: string | null
  institution_name?: string | null
  notes?: string | null
}

export interface UpdateAccountInput {
  name: string
  type: AccountType
  classification: AccountClassification
  currency_code: string
  opening_balance: string
  opening_balance_date?: string | null
  interest_rate?: string | null
  rate_type?: 'fixed' | 'variable' | null
  term_months?: number | null
  original_balance?: string | null
  institution_name?: string | null
  notes?: string | null
}

export function createAccountsRepo() {
  const db = useDb()

  async function create(input: CreateAccountInput) {
    const now = new Date().toISOString()
    const id = uuidv4()

    await db.execute(
      `
      INSERT INTO accounts (
        id, name, type, classification, currency_code,
        opening_balance, opening_balance_date,
        interest_rate, rate_type, term_months, original_balance,
        institution_name, notes, is_archived, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
      `,
      [
        id,
        input.name,
        input.type,
        input.classification,
        input.currency_code ?? 'AUD',
        input.opening_balance ?? '0.0000',
        input.opening_balance_date ?? null,
        input.interest_rate ?? null,
        input.rate_type ?? null,
        input.term_months ?? null,
        input.original_balance ?? null,
        input.institution_name ?? null,
        input.notes ?? null,
        now,
        now,
      ]
    )

    return getById(id)
  }

  async function list(includeArchived = false): Promise<Account[]> {
    return db.select<Account>(
      `
      SELECT *
      FROM accounts
      WHERE (? = 1 OR is_archived = 0)
      ORDER BY is_archived ASC, created_at DESC
      `,
      [includeArchived ? 1 : 0]
    )
  }

  /**
   * Returns accounts with current_balance:
   *   opening_balance + SUM(amount for non-void transactions)
   */
  async function listWithBalances(includeArchived = false): Promise<AccountWithBalance[]> {
    return db.select<AccountWithBalance>(
      `
      SELECT
        a.*,
        -- Automatic original balance calculation if not manually overridden
        printf('%.2f', COALESCE(
          CAST(a.original_balance AS REAL),
          COALESCE(CAST(a.opening_balance AS REAL), 0)
        )) AS effective_original_balance,
        printf('%.2f', (
          COALESCE(CAST(a.opening_balance AS REAL), 0) + 
          (CASE a.classification WHEN 'liability' THEN -1 ELSE 1 END * (
            (SELECT COALESCE(SUM(
              CASE 
                WHEN t.status = 'void' THEN 0 
                WHEN t.type = 'expense' THEN -ABS(CAST(t.amount AS REAL))
                WHEN t.type IN ('income', 'loan_payment') THEN ABS(CAST(t.amount AS REAL))
                ELSE CAST(COALESCE(t.amount, 0) AS REAL)
              END
            ), 0) FROM transactions t WHERE t.account_id = a.id AND t.parent_id IS NULL AND (LOWER(a.type) != 'loan' OR COALESCE(a.opening_balance_date, '') = '' OR t.occurred_on >= a.opening_balance_date)) +
            (SELECT COALESCE(SUM(
              CASE
                WHEN it.type IN ('buy', 'withdraw') THEN -ABS(CAST(it.amount AS REAL))
                WHEN it.type IN ('sell', 'deposit') THEN ABS(CAST(it.amount AS REAL))
                ELSE CAST(COALESCE(it.amount, 0) AS REAL)
              END
            ), 0) FROM investment_transactions it WHERE it.account_id = a.id AND (LOWER(a.type) != 'loan' OR COALESCE(a.opening_balance_date, '') = '' OR it.occurred_on >= a.opening_balance_date))
          ))
        )) AS cash_balance,
        -- Market value of holdings
        printf('%.4f', (
          SELECT COALESCE(SUM(held.units * (
            SELECT CAST(p.price AS REAL) FROM (
              SELECT price, as_of_date, created_at FROM security_prices sp WHERE sp.security_id = held.security_id
              UNION ALL
              SELECT price, occurred_on as as_of_date, created_at FROM investment_transactions it WHERE it.security_id = held.security_id AND it.price IS NOT NULL
            ) p 
            ORDER BY p.as_of_date DESC, p.created_at DESC LIMIT 1
          )), 0)
          FROM (
            SELECT security_id, SUM(CASE WHEN type = 'sell' THEN -units ELSE units END) as units
            FROM investment_transactions
            WHERE account_id = a.id AND security_id IS NOT NULL AND (a.opening_balance_date IS NULL OR occurred_on >= a.opening_balance_date)
            GROUP BY security_id
          ) held
          WHERE held.units > 0
        )) AS market_value,
        (SELECT COUNT(*) FROM transactions t WHERE t.account_id = a.id AND t.status != 'void') +
        (SELECT COUNT(*) FROM investment_transactions it WHERE it.account_id = a.id) AS txn_count
      FROM accounts a
      WHERE (? = 1 OR a.is_archived = 0)
      ORDER BY a.is_archived ASC, a.created_at DESC
      `,
      [includeArchived ? 1 : 0]
    ).then(rows => rows.map(r => ({
      ...r,
      current_balance: new Big(r.cash_balance || '0.0000').plus(new Big(r.market_value || '0.0000')).toFixed(4)
    })))
  }

  async function getById(id: string): Promise<Account | null> {
    const rows = await db.select<Account>(
      `SELECT * FROM accounts WHERE id = ? LIMIT 1`,
      [id]
    )
    return rows[0] ?? null
  }

  async function update(id: string, input: UpdateAccountInput) {
    const now = new Date().toISOString()

    await db.execute(
      `
      UPDATE accounts
      SET
        name = ?,
        type = ?,
        classification = ?,
        currency_code = ?,
        opening_balance = ?,
        opening_balance_date = ?,
        interest_rate = ?,
        rate_type = ?,
        term_months = ?,
        original_balance = ?,
        institution_name = ?,
        notes = ?,
        updated_at = ?
      WHERE id = ?
      `,
      [
        input.name,
        input.type,
        input.classification,
        input.currency_code,
        input.opening_balance,
        input.opening_balance_date ?? null,
        input.interest_rate ?? null,
        input.rate_type ?? null,
        input.term_months ?? null,
        input.original_balance ?? null,
        input.institution_name ?? null,
        input.notes ?? null,
        now,
        id,
      ]
    )

    return getById(id)
  }

  async function archive(id: string) {
    const now = new Date().toISOString()

    await db.execute(
      `
      UPDATE accounts
      SET is_archived = 1, updated_at = ?
      WHERE id = ?
      `,
      [now, id]
    )

    return getById(id)
  }

  async function unarchive(id: string) {
    const now = new Date().toISOString()

    await db.execute(
      `
      UPDATE accounts
      SET is_archived = 0, updated_at = ?
      WHERE id = ?
      `,
      [now, id]
    )

    return getById(id)
  }

  async function getWithBalance(id: string): Promise<AccountWithBalance | null> {
    const rows = await db.select<AccountWithBalance>(
      `
      SELECT
        a.*,
        -- Automatic original balance calculation if not manually overridden
        printf('%.2f', COALESCE(
          CAST(a.original_balance AS REAL),
          COALESCE(CAST(a.opening_balance AS REAL), 0)
        )) AS effective_original_balance,
        printf('%.2f', (
          COALESCE(CAST(a.opening_balance AS REAL), 0) + 
          (CASE a.classification WHEN 'liability' THEN -1 ELSE 1 END * (
            (SELECT COALESCE(SUM(
              CASE 
                WHEN t.status = 'void' THEN 0 
                WHEN t.type = 'expense' THEN -ABS(CAST(t.amount AS REAL))
                WHEN t.type IN ('income', 'loan_payment') THEN ABS(CAST(t.amount AS REAL))
                ELSE CAST(COALESCE(t.amount, 0) AS REAL)
              END
            ), 0) FROM transactions t WHERE t.account_id = a.id AND t.parent_id IS NULL AND (LOWER(a.type) != 'loan' OR COALESCE(a.opening_balance_date, '') = '' OR t.occurred_on >= a.opening_balance_date)) +
            (SELECT COALESCE(SUM(
              CASE
                WHEN it.type IN ('buy', 'withdraw') THEN -ABS(CAST(it.amount AS REAL))
                WHEN it.type IN ('sell', 'deposit') THEN ABS(CAST(it.amount AS REAL))
                ELSE CAST(COALESCE(it.amount, 0) AS REAL)
              END
            ), 0) FROM investment_transactions it WHERE it.account_id = a.id AND (LOWER(a.type) != 'loan' OR COALESCE(a.opening_balance_date, '') = '' OR it.occurred_on >= a.opening_balance_date))
          ))
        )) AS cash_balance,
        -- Market value of holdings
        printf('%.4f', (
          SELECT COALESCE(SUM(held.units * (
            SELECT CAST(p.price AS REAL) FROM (
              SELECT price, as_of_date, created_at FROM security_prices sp WHERE sp.security_id = held.security_id
              UNION ALL
              SELECT price, occurred_on as as_of_date, created_at FROM investment_transactions it WHERE it.security_id = held.security_id AND it.price IS NOT NULL
            ) p 
            ORDER BY p.as_of_date DESC, p.created_at DESC LIMIT 1
          )), 0)
          FROM (
            SELECT security_id, SUM(CASE WHEN type = 'sell' THEN -units ELSE units END) as units
            FROM investment_transactions
            WHERE account_id = a.id AND security_id IS NOT NULL AND (a.opening_balance_date IS NULL OR occurred_on >= a.opening_balance_date)
            GROUP BY security_id
          ) held
          WHERE held.units > 0
        )) AS market_value,
        (SELECT COUNT(*) FROM transactions t WHERE t.account_id = a.id AND t.status != 'void') +
        (SELECT COUNT(*) FROM investment_transactions it WHERE it.account_id = a.id) AS txn_count
      FROM accounts a
      WHERE a.id = ?
      `,
      [id]
    )
    if (rows.length === 0) return null
    const r = rows[0]
    return {
      ...r,
      current_balance: new Big(r.cash_balance || '0.0000').plus(new Big(r.market_value || '0.0000')).toFixed(4)
    }
  }

  /** Returns daily end-of-day running balance for an account, oldest-first. */
  async function getBalanceHistory(id: string): Promise<{ date: string; balance: string }[]> {
    const account = await getById(id)
    if (!account) return []

    const openingDate = account.opening_balance_date

    // Combined running balance using UNION ALL
    const combined = await db.select<{
      occurred_on: string
      running: string
    }>(`
      SELECT
        occurred_on,
        printf('%.4f', CAST(?1 AS REAL) + (CASE ?2 WHEN 'liability' THEN -1 ELSE 1 END * SUM(delta) OVER (ORDER BY occurred_on ASC, created_at ASC, tid ASC))) AS running
      FROM (
        SELECT 
          id AS tid,
          occurred_on, 
          created_at,
          CASE 
            WHEN type = 'expense' THEN -ABS(CAST(amount AS REAL))
            WHEN type IN ('income', 'loan_payment') THEN ABS(CAST(amount AS REAL))
            ELSE CAST(amount AS REAL)
          END AS delta 
        FROM transactions 
        WHERE account_id = ?3 AND status != 'void' AND parent_id IS NULL AND (?4 IS NULL OR occurred_on >= ?4)
        
        UNION ALL
        
        SELECT 
          id AS tid,
          occurred_on, 
          created_at,
          CASE
            WHEN type IN ('buy', 'withdraw') THEN -ABS(CAST(amount AS REAL))
            WHEN type IN ('sell', 'deposit') THEN ABS(CAST(amount AS REAL))
            ELSE CAST(amount AS REAL)
          END AS delta
        FROM investment_transactions
        WHERE account_id = ?3 AND (?4 IS NULL OR occurred_on >= ?4)
      )
      ORDER BY occurred_on ASC, created_at ASC
    `, [account.opening_balance, account.classification, id, openingDate])

    if (combined.length === 0) {
      if (openingDate) {
        return [{ date: openingDate, balance: account.opening_balance }]
      }
      return []
    }

    const dayMap: Record<string, string> = {}
    for (const t of combined) {
      dayMap[t.occurred_on] = t.running
    }

    const firstTxnDate = combined[0].occurred_on
    if (openingDate && openingDate < firstTxnDate) {
      dayMap[openingDate] = account.opening_balance
    }

    return Object.entries(dayMap)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, balance]) => ({ date, balance }))
  }

  async function search(query: string): Promise<Account[]> {
    const pattern = `%${query}%`
    return db.select<Account>(
      `
      SELECT *
      FROM accounts
      WHERE (name LIKE ? OR institution_name LIKE ?)
      ORDER BY is_archived ASC, name ASC
      LIMIT 20
      `,
      [pattern, pattern]
    )
  }

  return {
    create,
    list,
    listWithBalances,
    getById,
    get: getById,
    getWithBalance,
    getBalanceHistory,
    update,
    archive,
    unarchive,
    search,
  }
}

/**
 * Standard amortization formula to calculate monthly payment (PMT).
 * P = (r * L * (1 + r)^n) / ((1 + r)^n - 1)
 * r = monthly interest rate
 * L = principal (original balance)
 * n = number of payments (term months)
 */
export function calculateMonthlyPayment(account: Account): string | null {
  const effectiveOriginal = (account as any).effective_original_balance || account.original_balance
  if (!account.interest_rate || !account.term_months || !effectiveOriginal) return null

  const L = parseFloat(effectiveOriginal)
  const annualRate = parseFloat(account.interest_rate) / 100
  const r = annualRate / 12
  const n = account.term_months

  if (r === 0) return (L / n).toFixed(2)

  const payment = (r * L * Math.pow(1 + r, n)) / (Math.pow(1 + r, n) - 1)
  return payment.toFixed(2)
}
