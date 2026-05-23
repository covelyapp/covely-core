import { describe, it, expect, vi, beforeEach } from 'vitest'
import { generateCashFlowData } from './cashFlowService'
import { useDb } from '@/composables/useDb'

vi.mock('@/composables/useDb', () => ({
  useDb: vi.fn()
}))

describe('cashFlowService', () => {
  const mockDb = {
    select: vi.fn()
  }

  beforeEach(() => {
    vi.clearAllMocks()
    ;(useDb as any).mockReturnValue(mockDb)
  })

  it('correctly categorizes income and expenses', async () => {
    mockDb.select.mockResolvedValue([
      { category_name: 'Salary', type: 'income', total: '5000' },
      { category_name: 'Rent', type: 'expense', total: '2000' },
      { category_name: 'Groceries', type: 'expense', total: '500' },
      { category_name: null, type: 'adjustment', total: '50' } // Adjustment treated as outflow currently
    ])

    const res = await generateCashFlowData({ fromDate: '2024-01-01', toDate: '2024-01-31' })

    expect(res.summary.totalInflow).toBe(5050) // 5000 + 50 adjustment
    expect(res.summary.totalOutflow).toBe(2500) // 2000 + 500
    expect(res.summary.surplus).toBe(2550)
  })

  it('correctly handles adjustment signs', async () => {
    mockDb.select.mockResolvedValue([
      { category_name: 'Bonus', type: 'adjustment', total: '100' }, // Positive adjustment = inflow
      { category_name: 'Correction', type: 'adjustment', total: '-50' } // Negative adjustment = outflow
    ])

    const res = await generateCashFlowData({ fromDate: '2024-01-01', toDate: '2024-01-31' })

    expect(res.summary.totalInflow).toBe(100)
    expect(res.summary.totalOutflow).toBe(50)
  })

  it('should include loan_payments as outflows (even positive ones in loan accounts)', async () => {
    mockDb.select.mockResolvedValue([
      { category_name: 'Salary', type: 'income', total: '5000' },
      { category_name: 'Mortgage', type: 'loan_payment', total: '1500' } // Total is positive in loan account
    ])

    const res = await generateCashFlowData({ fromDate: '2024-01-01', toDate: '2024-01-31' })

    expect(res.summary.totalInflow).toBe(5000)
    expect(res.summary.totalOutflow).toBe(1500)
    expect(res.summary.surplus).toBe(3500)
  })
})
