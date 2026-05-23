import { describe, it, expect, vi, beforeEach } from 'vitest'
import { calculatePortfolio } from './HoldingsService'
import { createInvestmentTransactionsRepo } from './investmentTransactionsRepo'
import { createSecuritiesRepo } from './securitiesRepo'

// Mock the repos
vi.mock('./investmentTransactionsRepo', () => ({
  createInvestmentTransactionsRepo: vi.fn()
}))
vi.mock('./securitiesRepo', () => ({
  createSecuritiesRepo: vi.fn()
}))

describe('HoldingsService', () => {
  const mockSecurities = [
    { id: 'sec-vgs', symbol: 'VGS', name: 'Vanguard World', type: 'mf_etf', currency_code: 'AUD' }
  ]
  const mockPrices = new Map([['sec-vgs', '110.0000']]) 

  beforeEach(() => {
    vi.clearAllMocks()
    ;(createSecuritiesRepo as any).mockReturnValue({
      list: vi.fn().mockResolvedValue(mockSecurities),
      getLatestPrices: vi.fn().mockResolvedValue(mockPrices)
    })
  })

  it('calculates average cost basis correctly for multiple buys', async () => {
    const mockTrades: any[] = [
      {
        id: 't1', security_id: 'sec-vgs', type: 'buy', units: 10, price: '100.0000', 
        amount: '-1000.0000', commission: '0.0000', occurred_on: '2024-01-01', created_at: '2024-01-01'
      },
      {
        id: 't2', security_id: 'sec-vgs', type: 'buy', units: 10, price: '120.0000', 
        amount: '-1200.0000', commission: '0.0000', occurred_on: '2024-02-01', created_at: '2024-02-01'
      }
    ]
    ;(createInvestmentTransactionsRepo as any).mockReturnValue({
      list: vi.fn().mockResolvedValue(mockTrades)
    })

    const portfolio = await calculatePortfolio()
    const vgs = portfolio.holdings[0]

    expect(vgs.units).toBe(20)
    expect(vgs.totalCostBasis).toBe('2200.0000')
    expect(vgs.avgCost).toBe('110.0000') // (1000+1200)/20 = 110
    expect(vgs.marketValue).toBe('2200.0000') // 20 units * 110 price
    expect(vgs.unrealizedGain).toBe('0.0000')
  })

  it('calculates realized gain correctly on sell', async () => {
    const mockTrades: any[] = [
      {
        id: 't1', security_id: 'sec-vgs', type: 'buy', units: 10, price: '100.0000', 
        amount: '-1000.0000', commission: '0.0000', occurred_on: '2024-01-01', created_at: '2024-01-01'
      },
      {
        id: 't2', security_id: 'sec-vgs', type: 'sell', units: 5, price: '150.0000', 
        amount: '750.0000', commission: '0.0000', occurred_on: '2024-02-01', created_at: '2024-02-01'
      }
    ]
    ;(createInvestmentTransactionsRepo as any).mockReturnValue({
      list: vi.fn().mockResolvedValue(mockTrades)
    })

    const portfolio = await calculatePortfolio()
    const vgs = portfolio.holdings[0]

    // Buy 10 at $100. Cost $1000.
    // Sell 5 at $150. Proceeds $750.
    // Cost of 5 sold = 5 * $100 = $500.
    // Realized Gain = $750 - $500 = $250.
    
    expect(vgs.units).toBe(5)
    expect(vgs.realizedGain).toBe('250.0000')
    expect(vgs.totalCostBasis).toBe('500.0000') // Remaining 5 at $100
    expect(vgs.marketValue).toBe('550.0000') // 5 units * $110 current price
    expect(vgs.unrealizedGain).toBe('50.0000') // $550 - $500
  })

  it('handles commissions in cost basis and proceeds', async () => {
    const mockTrades: any[] = [
      {
        id: 't1', security_id: 'sec-vgs', type: 'buy', units: 10, price: '100.0000', 
        amount: '-1010.0000', commission: '10.0000', occurred_on: '2024-01-01', created_at: '2024-01-01'
      }
    ]
    ;(createInvestmentTransactionsRepo as any).mockReturnValue({
      list: vi.fn().mockResolvedValue(mockTrades)
    })

    const portfolio = await calculatePortfolio()
    const vgs = portfolio.holdings[0]

    // Buy 10 at $100 + $10 commission. Total cost $1010.
    expect(vgs.totalCostBasis).toBe('1010.0000')
    expect(vgs.avgCost).toBe('101.0000')
  })
})
