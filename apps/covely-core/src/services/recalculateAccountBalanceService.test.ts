import { describe, it, expect, vi, beforeEach } from 'vitest'
import { recalculateAccountBalanceHistory } from './recalculateAccountBalanceService'
import { createAccountsRepo } from '@/modules/accounts/accountsRepo'
import { createTransactionsRepo } from '@/modules/transactions/transactionsRepo'

// Mock the repos
vi.mock('@/modules/accounts/accountsRepo', () => ({
  createAccountsRepo: vi.fn()
}))
vi.mock('@/modules/transactions/transactionsRepo', () => ({
  createTransactionsRepo: vi.fn()
}))
vi.mock('@/composables/useDb', () => ({
  useDb: vi.fn(() => ({
    select: vi.fn().mockResolvedValue([])
  }))
}))

describe('recalculateAccountBalanceService', () => {
  const mockAccount = {
    id: 'acc-1',
    opening_balance: '1000.0000',
    opening_balance_date: '2024-01-01'
  }

  const mockTransactions = [
    { id: 't1', occurred_on: '2024-01-02', type: 'expense', amount: '-100.0000', status: 'posted', created_at: '2024-01-02T10:00:00Z' },
    { id: 't2', occurred_on: '2024-01-03', type: 'income', amount: '500.0000', status: 'posted', created_at: '2024-01-03T10:00:00Z' },
    { id: 't3', occurred_on: '2024-01-04', type: 'expense', amount: '-50.0000', status: 'posted', created_at: '2024-01-04T10:00:00Z' }
  ]

  beforeEach(() => {
    vi.clearAllMocks()
    ;(createAccountsRepo as any).mockReturnValue({
      getById: vi.fn().mockResolvedValue(mockAccount),
      get: vi.fn().mockResolvedValue(mockAccount)
    })
    ;(createTransactionsRepo as any).mockReturnValue({
      list: vi.fn().mockResolvedValue(mockTransactions)
    })
  })

  it('correctly calculates the ending balance', async () => {
    const result = await recalculateAccountBalanceHistory({ accountId: 'acc-1' })

    expect(result.startingBalance).toBe('1000.0000')
    expect(result.transactionCount).toBe(3)
    
    // 1000 - 100 + 500 - 50 = 1350
    expect(result.endingBalance).toBe('1350.00')
  })

  it('identifies the correct date range', async () => {
    const result = await recalculateAccountBalanceHistory({ accountId: 'acc-1' })
    expect(result.historyRange.from).toBe('2024-01-02')
    expect(result.historyRange.to).toBe('2024-01-04')
  })

  it('throws error if account is not found', async () => {
    ;(createAccountsRepo as any).mockReturnValue({
      getById: vi.fn().mockResolvedValue(null),
      get: vi.fn().mockResolvedValue(null)
    })
    await expect(recalculateAccountBalanceHistory({ accountId: 'acc-none' }))
      .rejects.toThrow('Account not found')
  })
})
