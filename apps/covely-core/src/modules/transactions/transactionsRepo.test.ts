import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createTransactionsRepo } from './transactionsRepo'

const dbMock = {
  execute: vi.fn().mockResolvedValue({ lastInsertId: 1, rowsAffected: 1 }),
  select: vi.fn().mockResolvedValue([]),
}

vi.mock('@/composables/useDb', () => ({
  useDb: vi.fn(() => dbMock)
}))

describe('transactionsRepo', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    dbMock.execute.mockResolvedValue({ lastInsertId: 1, rowsAffected: 1 })
    dbMock.select.mockResolvedValue([])
  })

  it('lists transactions with standard order', async () => {
    const repo = createTransactionsRepo()
    await repo.list()
    
    const [sql] = dbMock.select.mock.calls[0]
    expect(sql).toContain('SELECT * FROM transactions')
    expect(sql).toContain('ORDER BY occurred_on DESC')
  })

  it('applies category filter correctly', async () => {
    const repo = createTransactionsRepo()
    await repo.list({ category_id: 'cat-1' })
    
    const [sql, params] = dbMock.select.mock.calls[0]
    expect(sql).toContain('WHERE category_id = ?')
    expect(params).toContain('cat-1')
  })

  it('creates transaction with default status "posted"', async () => {
    const repo = createTransactionsRepo()
    await repo.create({
      account_id: 'acc-1',
      type: 'expense',
      amount: '1.0000',
      occurred_on: '2024-01-01'
    })
    
    const [sql, params] = dbMock.execute.mock.calls[0]
    expect(sql).toContain('INSERT INTO transactions')
    // Status is typically one of the later parameters
    expect(params).toContain('posted')
  })

  it('getAccountBalance includes loan_payment in calculation', async () => {
    const repo = createTransactionsRepo()
    await repo.getAccountBalance('acc-1')
    
    const [sql, params] = dbMock.select.mock.calls[0]
    expect(sql).toContain("WHEN t.type IN ('income', 'loan_payment') THEN ABS(CAST(t.amount AS REAL))")
    expect(params).toContain('acc-1')
  })

  it('handles bulk category updates', async () => {
    const repo = createTransactionsRepo()
    await repo.bulkUpdateCategory(['id-1', 'id-2'], 'cat-new')
    
    expect(dbMock.execute).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE transactions SET category_id = ?, updated_at = ? WHERE id IN (?,?)'),
      [
        'cat-new',
        expect.any(String), // updated_at
        'id-1',
        'id-2'
      ]
    )
  })

  it('suggested transfers finds pairing candidates', async () => {
    const repo = createTransactionsRepo()
    
    const mockImportTx: any = {
      id: 'tx-import-1',
      account_id: 'acc-1',
      type: 'expense',
      amount: '-100.0000',
      occurred_on: '2024-01-03',
      description: 'Outflow',
      status: 'posted'
    }

    const mockCounterpartTx: any = {
      id: 'tx-counter-1',
      account_id: 'acc-2',
      type: 'income',
      amount: '100.0000',
      occurred_on: '2024-01-04',
      description: 'Inflow',
      status: 'posted'
    }

    dbMock.select.mockImplementation(async (sql, _params) => {
      if (sql.includes('import_batch_id = ?') || sql.includes('import_batch_id =:import_batch_id')) {
        return [mockImportTx]
      }
      if (sql.includes('account_id != ?')) {
        return [mockCounterpartTx]
      }
      return []
    })

    const candidates = await repo.getReviewCandidates('batch-1')
    expect(candidates.suggestedTransfers).toHaveLength(1)
    expect(candidates.suggestedTransfers[0].importTxn.id).toBe('tx-import-1')
    expect(candidates.suggestedTransfers[0].counterpartTxn.id).toBe('tx-counter-1')
  })

  it('linkAsTransfer updates both transactions to transfer type', async () => {
    const repo = createTransactionsRepo()
    
    const tx1 = { id: 'tx-1', account_id: 'acc-1', amount: '-100.0000' }
    const tx2 = { id: 'tx-2', account_id: 'acc-2', amount: '100.0000' }

    dbMock.select.mockImplementation(async (sql, params) => {
      if (sql.includes('SELECT * FROM transactions WHERE id = ?')) {
        if (params?.[0] === 'tx-1') return [tx1]
        if (params?.[0] === 'tx-2') return [tx2]
      }
      if (sql.includes('SELECT type FROM accounts WHERE id = ?')) {
        return [{ type: 'checking' }]
      }
      return []
    })

    await repo.linkAsTransfer('tx-1', 'tx-2')

    expect(dbMock.execute).toHaveBeenCalledTimes(2)
    expect(dbMock.execute).toHaveBeenNthCalledWith(
      1,
      expect.stringContaining('UPDATE transactions SET type = ?, transfer_group_id = ?, category_id = NULL, updated_at = ? WHERE id = ?'),
      [
        'transfer',
        expect.any(String), // transfer_group_id
        expect.any(String), // updated_at
        'tx-1'
      ]
    )
    expect(dbMock.execute).toHaveBeenNthCalledWith(
      2,
      expect.stringContaining('UPDATE transactions SET type = ?, transfer_group_id = ?, category_id = NULL, updated_at = ? WHERE id = ?'),
      [
        'transfer',
        expect.any(String), // transfer_group_id
        expect.any(String), // updated_at
        'tx-2'
      ]
    )
  })
})
