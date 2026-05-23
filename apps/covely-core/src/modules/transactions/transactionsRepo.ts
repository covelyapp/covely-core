import { useDb } from '@/composables/useDb'
import { v4 as uuidv4 } from 'uuid'
import Big from 'big.js'

export type TransactionType = 'expense' | 'income' | 'transfer' | 'adjustment' | 'loan_payment'
export type TransactionStatus = 'posted' | 'pending' | 'reconciled' | 'void'

export interface Transaction {
  id: string
  account_id: string
  type: TransactionType
  status: TransactionStatus
  amount: string
  currency_code: string
  occurred_on: string      // YYYY-MM-DD
  description: string | null
  merchant_name: string | null
  notes: string | null
  category_id: string | null
  transfer_group_id: string | null
  external_ref: string | null
  import_batch_id: string | null
  hash: string | null
  tags: string[] | null
  parent_id: string | null
  created_at: string
  updated_at: string
}

// Internal row returned by SQLite
interface TransactionRow extends Omit<Transaction, 'tags'> {
  tags: string | null
}

function mapRowToTransaction(row: TransactionRow): Transaction {
  let parsedTags: string[] | null = null
  if (row.tags) {
    try {
      parsedTags = JSON.parse(row.tags)
    } catch {
      // fallback if not valid JSON
    }
  }
  return { ...row, tags: parsedTags }
}

export interface CreateTransactionInput {
  account_id: string
  type: TransactionType
  status?: TransactionStatus
  amount: string
  currency_code?: string
  occurred_on: string
  description?: string | null
  merchant_name?: string | null
  notes?: string | null
  category_id?: string | null
  tags?: string[] | null
}

export interface UpdateTransactionInput {
  account_id: string
  type: TransactionType
  status: TransactionStatus
  amount: string
  currency_code: string
  occurred_on: string
  description?: string | null
  merchant_name?: string | null
  notes?: string | null
  category_id?: string | null
  tags?: string[] | null
}

export interface TransactionFilters {
  account_id?: string
  type?: TransactionType
  status?: TransactionStatus
  category_id?: string
  search_query?: string
  from_date?: string   // YYYY-MM-DD
  to_date?: string     // YYYY-MM-DD
  limit?: number
  offset?: number
  import_batch_id?: string
}

export interface TransferAccountsInput {
  source_account_id: string
  destination_account_id: string
  amount: string
  occurred_on: string
  description?: string | null
  notes?: string | null
  source_currency_code?: string
  destination_currency_code?: string
}

export interface TransferResult {
  transfer_group_id: string
  source_transaction: Transaction
  destination_transaction: Transaction
  source_updated_balance: string
  destination_updated_balance: string
}

export function createTransactionsRepo() {
  const db = useDb()

  async function create(input: CreateTransactionInput): Promise<Transaction | null> {
    const now = new Date().toISOString()
    const id = uuidv4()

    await db.execute(
      `
      INSERT INTO transactions (
        id, account_id, type, status, amount, currency_code,
        occurred_on, description, merchant_name, notes,
        category_id, transfer_group_id, external_ref, import_batch_id,
        hash, tags, parent_id, created_at, updated_at, amount_cents
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, NULL, ?, ?, 0)
      `,
      [
        id,
        input.account_id,
        input.type,
        input.status ?? 'posted',
        input.amount,
        input.currency_code ?? 'AUD',
        input.occurred_on,
        input.description ?? null,
        input.merchant_name ?? null,
        input.notes ?? null,
        input.category_id ?? null,
        input.tags ? JSON.stringify(input.tags) : null,
        now,
        now,
      ]
    )

    return getById(id)
  }

  async function list(filters: TransactionFilters = {}): Promise<Transaction[]> {
    const conditions: string[] = []
    const params: unknown[] = []

    if (filters.account_id) {
      conditions.push('account_id = ?')
      params.push(filters.account_id)
    }
    if (filters.category_id) {
      if (filters.category_id === 'uncategorised') {
        conditions.push('category_id IS NULL')
      } else {
        // Match parent if either the parent OR its children have this category
        conditions.push(`(category_id = ? OR id IN (SELECT parent_id FROM transactions WHERE category_id = ? AND parent_id IS NOT NULL))`)
        params.push(filters.category_id, filters.category_id)
      }
    }
    if (filters.search_query) {
      const term = `%${filters.search_query}%`
      // Match parent if either the parent OR its children match the search term
      conditions.push(`(
        (description LIKE ? OR merchant_name LIKE ? OR notes LIKE ?)
        OR id IN (
          SELECT parent_id FROM transactions 
          WHERE (description LIKE ? OR merchant_name LIKE ? OR notes LIKE ?) 
          AND parent_id IS NOT NULL
        )
      )`)
      params.push(term, term, term, term, term, term)
    }
    if (filters.type) {
      conditions.push('type = ?')
      params.push(filters.type)
    }
    if (filters.status) {
      conditions.push('status = ?')
      params.push(filters.status)
    }
    if (filters.from_date) {
      conditions.push('occurred_on >= ?')
      params.push(filters.from_date)
    }
    if (filters.to_date) {
      conditions.push('occurred_on <= ?')
      params.push(filters.to_date)
    }
    if (filters.import_batch_id) {
      conditions.push('import_batch_id = ?')
      params.push(filters.import_batch_id)
    }

    // By default, exclude child transactions from list views
    // unless specifically requested or filtering by parent
    if (!conditions.some(c => c.includes('parent_id'))) {
      conditions.push('parent_id IS NULL')
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''
    const limit = filters.limit ?? 1000
    const offset = filters.offset ?? 0

    const rows = await db.select<TransactionRow>(
      `SELECT * FROM transactions ${where} ORDER BY occurred_on DESC, created_at DESC LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    )
    return rows.map(mapRowToTransaction)
  }

  async function getById(id: string): Promise<Transaction | null> {
    const rows = await db.select<TransactionRow>(
      `SELECT * FROM transactions WHERE id = ? LIMIT 1`,
      [id]
    )
    return rows[0] ? mapRowToTransaction(rows[0]) : null
  }

  async function getLinkedCounterpart(txnId: string, transferGroupId: string): Promise<Transaction | null> {
    const rows = await db.select<TransactionRow>(
      `SELECT * FROM transactions WHERE transfer_group_id = ? AND id != ? LIMIT 1`,
      [transferGroupId, txnId]
    )
    return rows[0] ? mapRowToTransaction(rows[0]) : null
  }

  async function update(id: string, input: UpdateTransactionInput): Promise<Transaction | null> {
    const now = new Date().toISOString()

    await db.execute(
      `
      UPDATE transactions
      SET
        account_id = ?,
        type = ?,
        status = ?,
        amount = ?,
        currency_code = ?,
        occurred_on = ?,
        description = ?,
        merchant_name = ?,
        notes = ?,
        category_id = ?,
        tags = ?,
        parent_id = ?,
        updated_at = ?
      WHERE id = ?
      `,
      [
        input.account_id,
        input.type,
        input.status,
        input.amount,
        input.currency_code,
        input.occurred_on,
        input.description ?? null,
        input.merchant_name ?? null,
        input.notes ?? null,
        input.category_id ?? null,
        input.tags ? JSON.stringify(input.tags) : null,
        (input as any).parent_id ?? null,
        now,
        id,
      ]
    )

    return getById(id)
  }

  async function remove(id: string): Promise<void> {
    await db.execute(`DELETE FROM transactions WHERE id = ?`, [id])
  }

  async function countByAccount(account_id: string): Promise<number> {
    const rows = await db.select<{ count: number }>(
      `SELECT COUNT(*) as count FROM transactions WHERE account_id = ?`,
      [account_id]
    )
    return rows[0]?.count ?? 0
  }

  async function getAccountBalance(account_id: string): Promise<string> {
    const rows = await db.select<{ current_balance: string }>(`
      SELECT
        printf('%.4f', CAST(a.opening_balance AS REAL) + (CASE a.classification WHEN 'liability' THEN -1 ELSE 1 END * (
          COALESCE((
            SELECT SUM(
              CASE 
                WHEN t.status = 'void' THEN 0
                WHEN t.type = 'expense' THEN -ABS(CAST(t.amount AS REAL))
                WHEN t.type IN ('income', 'loan_payment') THEN ABS(CAST(t.amount AS REAL))
                ELSE CAST(t.amount AS REAL)
              END
            ) FROM transactions t WHERE t.account_id = a.id
          ), 0) +
          COALESCE((
            SELECT SUM(CAST(it.amount AS REAL)) FROM investment_transactions it WHERE it.account_id = a.id
          ), 0)
        ))) AS current_balance
      FROM accounts a
      WHERE a.id = ?
    `, [account_id])
    return rows[0]?.current_balance ?? '0.0000'
  }

  async function transferBetweenAccounts(input: TransferAccountsInput): Promise<TransferResult> {
    if (Number(input.amount) <= 0) {
      throw new Error('Transfer amount must be greater than zero')
    }
    if (input.source_account_id === input.destination_account_id) {
      throw new Error('Source and destination accounts must be different')
    }

    const sourceAccRows = await db.select<{ currency_code: string, is_archived: number, type: string }>('SELECT currency_code, is_archived, type FROM accounts WHERE id = ? LIMIT 1', [input.source_account_id])
    const destAccRows = await db.select<{ currency_code: string, is_archived: number, type: string }>('SELECT currency_code, is_archived, type FROM accounts WHERE id = ? LIMIT 1', [input.destination_account_id])

    if (!sourceAccRows[0] || !destAccRows[0]) {
      throw new Error('One or both accounts not found')
    }
    if (sourceAccRows[0].is_archived === 1 || destAccRows[0].is_archived === 1) {
      throw new Error('Cannot transfer involving an archived account')
    }

    const sourceCurrency = input.source_currency_code ?? sourceAccRows[0].currency_code
    const destCurrency = input.destination_currency_code ?? destAccRows[0].currency_code
    
    if (sourceCurrency !== destCurrency) {
      throw new Error('Currency mismatch: cross-currency transfers are not supported in MVP')
    }

    const transferGroupId = uuidv4()
    const sourceTxId = uuidv4()
    const destTxId = uuidv4()
    const now = new Date().toISOString()

    // A transfer is only a 'loan_payment' if it is a repayment (moving money INTO a loan)
    const transferType = destAccRows[0].type === 'loan' ? 'loan_payment' : 'transfer'

    // Using a single INSERT statement guarantees atomicity in SQLite
    // without needing explicit BEGIN/COMMIT across the Tauri IPC bridge.
    await db.execute(
      `
      INSERT INTO transactions (
        id, account_id, type, status, amount, currency_code,
        occurred_on, description, merchant_name, notes,
        category_id, transfer_group_id, external_ref, import_batch_id,
        hash, created_at, updated_at, amount_cents
      )
      VALUES 
        (?, ?, ?, 'posted', ?, ?, ?, ?, NULL, ?, NULL, ?, NULL, NULL, NULL, ?, ?, 0),
        (?, ?, ?, 'posted', ?, ?, ?, ?, NULL, ?, NULL, ?, NULL, NULL, NULL, ?, ?, 0)
      `,
      [
        // Source row values
        sourceTxId,
        input.source_account_id,
        transferType,
        new Big(input.amount).times(-1).toFixed(4),
        sourceCurrency,
        input.occurred_on,
        input.description ?? null,
        input.notes ?? null,
        transferGroupId,
        now,
        now,
        // Destination row values
        destTxId,
        input.destination_account_id,
        transferType,
        input.amount,
        destCurrency,
        input.occurred_on,
        input.description ?? null,
        input.notes ?? null,
        transferGroupId,
        now,
        now
      ]
    )

    const sourceTx = await getById(sourceTxId)
    const destTx = await getById(destTxId)

    if (!sourceTx || !destTx) {
      throw new Error('Failed to retrieve inserted transactions')
    }

    const sourceUpdatedBalance = await getAccountBalance(input.source_account_id)
    const destUpdatedBalance = await getAccountBalance(input.destination_account_id)

    return {
      transfer_group_id: transferGroupId,
      source_transaction: sourceTx,
      destination_transaction: destTx,
      source_updated_balance: sourceUpdatedBalance,
      destination_updated_balance: destUpdatedBalance
    }
  }

  async function bulkCreate(transactions: Transaction[]): Promise<void> {
    if (transactions.length === 0) return

    const chunkSize = 50
    for (let i = 0; i < transactions.length; i += chunkSize) {
      const chunk = transactions.slice(i, i + chunkSize)
      
      const valuesParam = chunk.map(() => '(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)').join(', ')
      const bindValues = chunk.flatMap(txn => [
        txn.id,
        txn.account_id,
        txn.type,
        txn.status,
        txn.amount,
        txn.currency_code,
        txn.occurred_on,
        txn.description ?? null,
        txn.merchant_name ?? null,
        txn.notes ?? null,
        txn.category_id ?? null,
        txn.transfer_group_id ?? null,
        txn.external_ref ?? null,
        txn.import_batch_id ?? null,
        txn.hash ?? null,
        txn.tags ? JSON.stringify(txn.tags) : null,
        txn.created_at,
        txn.updated_at,
      ])

      await db.execute(
        `
        INSERT INTO transactions (
          id, account_id, type, status, amount, currency_code,
          occurred_on, description, merchant_name, notes,
          category_id, transfer_group_id, external_ref, import_batch_id,
          hash, tags, created_at, updated_at, amount_cents
        )
        VALUES ${valuesParam}
        `,
        bindValues
      )
    }
  }

  async function getUniqueMerchants(): Promise<string[]> {
    const rows = await db.select<{ merchant_name: string }>(
      `SELECT DISTINCT merchant_name FROM transactions WHERE merchant_name IS NOT NULL AND merchant_name != '' ORDER BY merchant_name ASC`
    )
    return rows.map(r => r.merchant_name)
  }

  async function bulkUpdateCategory(ids: string[], category_id: string | null): Promise<void> {
    if (ids.length === 0) return
    const now = new Date().toISOString()
    const placeholders = ids.map(() => '?').join(',')
    await db.execute(
      `UPDATE transactions SET category_id = ?, updated_at = ? WHERE id IN (${placeholders})`,
      [category_id, now, ...ids]
    )
  }

  async function getHashesByAccount(accountId: string): Promise<Set<string>> {
    const rows = await db.select<{ hash: string }>(
      `SELECT hash FROM transactions WHERE account_id = ? AND hash IS NOT NULL`,
      [accountId]
    )
    return new Set(rows.map(r => r.hash))
  }

  /**
   * Retrieves transactions for a specific account within a date window (-1 to +1 day)
   * that match the exact amount. Used for fuzzy duplicate detection.
   */
  async function getPotentialDuplicates(accountId: string, baseDate: string, amount: string): Promise<Transaction[]> {
    // SQLite date modifiers: baseDate must be YYYY-MM-DD
    const rows = await db.select<TransactionRow>(`
      SELECT * FROM transactions
      WHERE account_id = ?
        AND ABS(CAST(amount AS REAL)) = ABS(CAST(? AS REAL))
        AND status != 'void'
        AND occurred_on >= date(?, '-1 day')
        AND occurred_on <= date(?, '+1 day')
    `, [accountId, amount, baseDate, baseDate])

    return rows.map(mapRowToTransaction)
  }

  async function getTransactionsForRecalculation(account_id: string, from_date?: string, include_pending = false): Promise<Transaction[]> {
    const conditions = ['account_id = ?']
    const params: unknown[] = [account_id]
    
    if (from_date) {
      conditions.push('occurred_on >= ?')
      params.push(from_date)
    }

    if (!include_pending) {
      conditions.push(`status != 'pending'`)
    }
    
    conditions.push(`status != 'void'`)

    const where = `WHERE ${conditions.join(' AND ')}`

    const rows = await db.select<TransactionRow>(
      `SELECT * FROM transactions ${where} ORDER BY occurred_on ASC, created_at ASC, id ASC`,
      params
    )
    return rows.map(mapRowToTransaction)
  }

  async function getExternalRefsByAccount(accountId: string): Promise<Set<string>> {
    const rows = await db.select<{ external_ref: string }>(
      `SELECT external_ref FROM transactions WHERE account_id = ? AND external_ref IS NOT NULL`,
      [accountId]
    )
    return new Set(rows.map(r => r.external_ref))
  }

  async function convertToTransfer(transactionId: string, targetAccountId: string): Promise<void> {
    const txn = await getById(transactionId)
    if (!txn) throw new Error('Transaction not found')
    if (txn.account_id === targetAccountId) throw new Error('Source and destination accounts must be different')

    // Determine if this is a loan repayment (inflow to loan) or a generic transfer (draw/other)
    const sourceAccRows = await db.select<{ type: string }>('SELECT type FROM accounts WHERE id = ? LIMIT 1', [txn.account_id])
    const targetAccRows = await db.select<{ type: string }>('SELECT type FROM accounts WHERE id = ? LIMIT 1', [targetAccountId])
    
    if (!targetAccRows[0]) throw new Error('Target account not found')

    const sourceAccType = sourceAccRows[0]?.type
    const targetAccType = targetAccRows[0].type
    
    let isLoanRepayment = false
    if (sourceAccType === 'loan') {
      // If starting from loan account, it's a repayment if amount is positive
      isLoanRepayment = new Big(txn.amount).gt(0)
    } else if (targetAccType === 'loan') {
      // If target is loan account, it's a repayment if the mirrored amount is positive (source is negative)
      isLoanRepayment = new Big(txn.amount).lt(0)
    }

    const transferType = isLoanRepayment ? 'loan_payment' : 'transfer'

    const transferGroupId = uuidv4()
    const now = new Date().toISOString()
    const otherTxId = uuidv4()

    // 1. Update the existing transaction to be a transfer/loan_payment
    await db.execute(
      `UPDATE transactions SET type = ?, transfer_group_id = ?, category_id = NULL, updated_at = ? WHERE id = ?`,
      [transferType, transferGroupId, now, transactionId]
    )

    // 2. Create the mirrored transaction in the target account
    await db.execute(
      `
      INSERT INTO transactions (
        id, account_id, type, status, amount, currency_code,
        occurred_on, description, merchant_name, notes,
        category_id, transfer_group_id, created_at, updated_at, amount_cents
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, 0)
      `,
      [
        otherTxId,
        targetAccountId,
        transferType,
        txn.status,
        new Big(txn.amount).times(-1).toFixed(4),
        txn.currency_code,
        txn.occurred_on,
        txn.description ?? null,
        txn.merchant_name ?? null,
        txn.notes ?? null,
        transferGroupId,
        now,
        now
      ]
    )
  }

  async function linkAsTransfer(txId1: string, txId2: string): Promise<void> {
    const t1 = await getById(txId1)
    const t2 = await getById(txId2)
    if (!t1 || !t2) throw new Error('One or both transactions not found')

    const a1Rows = await db.select<{ type: string }>('SELECT type FROM accounts WHERE id = ? LIMIT 1', [t1.account_id])
    const a2Rows = await db.select<{ type: string }>('SELECT type FROM accounts WHERE id = ? LIMIT 1', [t2.account_id])

    const a1Type = a1Rows[0]?.type
    const a2Type = a2Rows[0]?.type

    let isLoanRepayment = false
    if (a1Type === 'loan') {
      isLoanRepayment = new Big(t1.amount).gt(0)
    } else if (a2Type === 'loan') {
      isLoanRepayment = new Big(t1.amount).lt(0)
    }

    const transferType = isLoanRepayment ? 'loan_payment' : 'transfer'
    const transferGroupId = uuidv4()
    const now = new Date().toISOString()

    await db.execute(
      `UPDATE transactions SET type = ?, transfer_group_id = ?, category_id = NULL, updated_at = ? WHERE id = ?`,
      [transferType, transferGroupId, now, txId1]
    )
    await db.execute(
      `UPDATE transactions SET type = ?, transfer_group_id = ?, category_id = NULL, updated_at = ? WHERE id = ?`,
      [transferType, transferGroupId, now, txId2]
    )
  }

  async function search(query: string): Promise<Transaction[]> {
    return list({ search_query: query, limit: 100 })
  }

  async function getDateRange(accountId: string): Promise<{ minDate: string | null; maxDate: string | null }> {
    const rows = await db.select<{ min_date: string | null; max_date: string | null }>(
      `SELECT MIN(occurred_on) as min_date, MAX(occurred_on) as max_date 
       FROM transactions 
       WHERE account_id = ? AND status != 'void'`,
      [accountId]
    )
    return {
      minDate: rows[0]?.min_date ?? null,
      maxDate: rows[0]?.max_date ?? null,
    }
  }

  async function getReviewCandidates(batchId: string) {
    const allInBatch = await list({ import_batch_id: batchId, limit: 10000 })
    
    const unmatchedTransfers = allInBatch.filter(t => t.type === 'transfer' && t.transfer_group_id === null)
    const unsupportedInvestments = allInBatch.filter(t => t.tags?.includes('unsupported_investment'))
    
    const duplicateCandidates: Transaction[] = []
    const suggestedTransfers: { importTxn: Transaction; counterpartTxn: Transaction }[] = []
    
    for (const t of allInBatch) {
      if (unsupportedInvestments.includes(t)) continue
      if (t.type === 'transfer' && t.transfer_group_id !== null) continue
      
      const potentialDupes = await getPotentialDuplicates(t.account_id, t.occurred_on, t.amount)
      const externalDupes = potentialDupes.filter(d => d.import_batch_id !== batchId && d.id !== t.id)
      
      if (externalDupes.length > 0) {
        duplicateCandidates.push(t)
      }

      const tEffective = t.type === 'expense' ? -Math.abs(Number(t.amount)) : 
                         (t.type === 'income' || t.type === 'loan_payment' ? Math.abs(Number(t.amount)) : 
                         Number(t.amount))

      // Check for transfer counterparts (opposite sign, same amount, different account, +/- 2 days)
      const counterpartRows = await db.select<TransactionRow>(`
        SELECT * FROM transactions
        WHERE account_id != ?
          AND ABS(CAST(amount AS REAL)) = ABS(CAST(? AS REAL))
          AND (
            (CASE type 
              WHEN 'expense' THEN -ABS(CAST(amount AS REAL)) 
              WHEN 'income' THEN ABS(CAST(amount AS REAL)) 
              WHEN 'loan_payment' THEN ABS(CAST(amount AS REAL)) 
              ELSE CAST(amount AS REAL) 
            END) * ?
          ) < 0
          AND status != 'void'
          AND parent_id IS NULL
          AND transfer_group_id IS NULL
          AND occurred_on >= date(?, '-2 day')
          AND occurred_on <= date(?, '+2 day')
      `, [t.account_id, t.amount, tEffective, t.occurred_on, t.occurred_on])
      
      const counterparts = counterpartRows.map(mapRowToTransaction)
      const match = counterparts[0]
      if (match) {
        const alreadySuggested = suggestedTransfers.some(st => st.counterpartTxn.id === match.id)
        if (!alreadySuggested) {
          suggestedTransfers.push({
            importTxn: t,
            counterpartTxn: match
          })
        }
      }
    }

    return {
      unmatchedTransfers,
      unsupportedInvestments,
      duplicateCandidates,
      suggestedTransfers
    }
  }

  async function getSplits(parentId: string): Promise<Transaction[]> {
    const rows = await db.select<TransactionRow>(
      `SELECT * FROM transactions WHERE parent_id = ? ORDER BY created_at ASC`,
      [parentId]
    )
    return rows.map(mapRowToTransaction)
  }

  /**
   * Applies splits to a transaction.
   * 1. Validates total matches parent.
   * 2. Removes existing splits.
   * 3. Sets parent category to 'cat-sys-split'.
   * 4. Inserts new split rows.
   */
  async function applySplits(parentId: string, splits: { category_id: string; amount: string; notes?: string }[]): Promise<void> {
    const parent = await getById(parentId)
    if (!parent) throw new Error('Parent transaction not found')

    const totalSplits = splits.reduce((sum, s) => sum.plus(new Big(s.amount)), new Big(0))
    if (!totalSplits.eq(new Big(parent.amount))) {
      throw new Error(`Total split amount (${totalSplits.toFixed(4)}) must equal parent amount (${parent.amount})`)
    }

    const now = new Date().toISOString()

    // 1. Clear existing splits
    await db.execute(`DELETE FROM transactions WHERE parent_id = ?`, [parentId])

    // 2. Update parent category to 'Split' system category
    await db.execute(
      `UPDATE transactions SET category_id = 'cat-sys-split', updated_at = ? WHERE id = ?`,
      [now, parentId]
    )

    // 3. Insert new splits
    for (const split of splits) {
      const id = uuidv4()
      await db.execute(
        `
        INSERT INTO transactions (
          id, account_id, type, status, amount, currency_code,
          occurred_on, description, merchant_name, notes,
          category_id, parent_id, created_at, updated_at, amount_cents
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
        `,
        [
          id,
          parent.account_id,
          parent.type,
          parent.status,
          split.amount,
          parent.currency_code,
          parent.occurred_on,
          parent.description,
          parent.merchant_name,
          split.notes ?? null,
          split.category_id,
          parentId,
          now,
          now
        ]
      )
    }
  }

  async function removeSplits(parentId: string): Promise<void> {
    const now = new Date().toISOString()
    await db.execute(`DELETE FROM transactions WHERE parent_id = ?`, [parentId])
    await db.execute(
      `UPDATE transactions SET category_id = NULL, updated_at = ? WHERE id = ?`,
      [now, parentId]
    )
  }

  return { 
    create, bulkCreate, list, getById, update, remove, 
    countByAccount, getHashesByAccount, getExternalRefsByAccount, transferBetweenAccounts, 
    getTransactionsForRecalculation, getUniqueMerchants, bulkUpdateCategory,
    getPotentialDuplicates, convertToTransfer, linkAsTransfer, search, getAccountBalance,
    getDateRange, getReviewCandidates, getSplits, applySplits, removeSplits,
    getLinkedCounterpart
  }
}
