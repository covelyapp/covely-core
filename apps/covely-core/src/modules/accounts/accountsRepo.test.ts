import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createAccountsRepo } from './accountsRepo'

const dbMock = {
  execute: vi.fn().mockResolvedValue({ lastInsertId: 1, rowsAffected: 1 }),
  select: vi.fn().mockResolvedValue([]),
}

vi.mock('@/composables/useDb', () => ({
  useDb: vi.fn(() => dbMock)
}))

describe('accountsRepo', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    dbMock.execute.mockResolvedValue({ lastInsertId: 1, rowsAffected: 1 })
    dbMock.select.mockResolvedValue([])
  })

  it('listWithBalances includes the market value calculation JOIN', async () => {
    const repo = createAccountsRepo()
    await repo.listWithBalances()
    
    const [sql] = dbMock.select.mock.calls[0]
    // Verify our new market value logic is in the SQL
    expect(sql).toContain('Market value of holdings')
    expect(sql).toContain('security_prices')
    expect(sql).toContain('investment_transactions')
  })

  it('getWithBalance includes market value calculation and liability sign logic', async () => {
    const repo = createAccountsRepo()
    await repo.getWithBalance('acc-1')
    
    const [sql, params] = dbMock.select.mock.calls[0]
    expect(sql).toContain('Market value of holdings')
    expect(sql).toContain("CASE a.classification WHEN 'liability' THEN -1 ELSE 1 END")
    expect(params).toContain('acc-1')
  })

  it('listWithBalances includes liability sign logic', async () => {
    const repo = createAccountsRepo()
    await repo.listWithBalances()
    
    const [sql] = dbMock.select.mock.calls[0]
    expect(sql).toContain("CASE a.classification WHEN 'liability' THEN -1 ELSE 1 END")
  })

  it('filtering archived accounts works', async () => {
    const repo = createAccountsRepo()
    await repo.list(false) // active only
    
    const [sql, params] = dbMock.select.mock.calls[0]
    expect(sql).toContain('WHERE (? = 1 OR is_archived = 0)')
    expect(params).toContain(0)
  })

  it('can create an account', async () => {
    const repo = createAccountsRepo()
    await repo.create({
      name: 'Test Account',
      type: 'checking',
      classification: 'asset',
      currency_code: 'AUD',
      opening_balance: '10.0000'
    })
    
    const [sql] = dbMock.execute.mock.calls[0]
    expect(sql).toContain('INSERT INTO accounts')
  })
})
