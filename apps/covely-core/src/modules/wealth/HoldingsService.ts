import { createInvestmentTransactionsRepo, type InvestmentTransaction } from './investmentTransactionsRepo'
import { createSecuritiesRepo, type Security } from './securitiesRepo'
import Big from 'big.js'

export interface Holding {
  securityId: string
  security?: Security
  units: number
  avgCost: string
  totalCostBasis: string
  marketPrice: string
  marketValue: string
  unrealizedGain: string
  unrealizedGainPercent: number
  realizedGain: string
}

export interface PortfolioSummary {
  holdings: Holding[]
  totalValue: string
  totalCostBasis: string
  totalUnrealizedGain: string
  totalRealizedGain: string
}

export async function calculatePortfolio(filters: { account_id?: string } = {}): Promise<PortfolioSummary> {
  const tradeRepo = createInvestmentTransactionsRepo()
  const securityRepo = createSecuritiesRepo()

  const [trades, allSecurities, latestPrices] = await Promise.all([
    tradeRepo.list(filters),
    securityRepo.list(),
    securityRepo.getLatestPrices()
  ])

  const securityMap = new Map(allSecurities.map(s => [s.id, s]))
  
  // Group trades by security
  const tradesBySecurity = new Map<string, InvestmentTransaction[]>()
  for (const t of trades) {
    if (!t.security_id) continue // Skip cash-only movements for holding calc
    if (!tradesBySecurity.has(t.security_id)) tradesBySecurity.set(t.security_id, [])
    tradesBySecurity.get(t.security_id)!.push(t)
  }

  const holdings: Holding[] = []
  let totalValue = new Big(0)
  let totalCostBasisSum = new Big(0)
  let totalUnrealizedGain = new Big(0)
  let totalRealizedGain = new Big(0)

  for (const [sId, sTrades] of tradesBySecurity.entries()) {
    // Sort oldest first for running calc
    const sortedTrades = [...sTrades].sort((a, b) => a.occurred_on.localeCompare(b.occurred_on) || a.created_at.localeCompare(b.created_at))
    
    let currentUnits = new Big(0)
    let totalCostBasis = new Big(0) // for currently held units
    let runningRealizedGain = new Big(0)
    
    // Average Cost Basis calculation
    for (const t of sortedTrades) {
      if (t.type === 'buy') {
        currentUnits = currentUnits.plus(t.units)
        // Cost of this buy includes commission
        const buyCost = new Big(t.amount || 0).abs()
        totalCostBasis = totalCostBasis.plus(buyCost)
      } else if (t.type === 'sell') {
        if (currentUnits.lte(0)) continue 
        
        const avgCostBefore = totalCostBasis.div(currentUnits)
        const unitsSold = currentUnits.lt(t.units) ? currentUnits : new Big(t.units)
        
        const costOfUnitsSold = unitsSold.times(avgCostBefore)
        const proceeds = new Big(t.amount || 0)
        
        runningRealizedGain = runningRealizedGain.plus(proceeds.minus(costOfUnitsSold))
        
        currentUnits = currentUnits.minus(unitsSold)
        totalCostBasis = totalCostBasis.minus(costOfUnitsSold)
      }
    }

    if (currentUnits.gt(0) || !runningRealizedGain.eq(0)) {
      const security = securityMap.get(sId)
      const marketPrice = new Big(latestPrices.get(sId) || '0.0000')
      const marketValue = currentUnits.times(marketPrice)
      const unrealizedGain = marketValue.minus(totalCostBasis)
      const unrealizedPercent = totalCostBasis.gt(0) ? unrealizedGain.div(totalCostBasis).times(100).toNumber() : 0
      const avgCost = currentUnits.gt(0) ? totalCostBasis.div(currentUnits) : new Big(0)

      holdings.push({
        securityId: sId,
        security,
        units: currentUnits.toNumber(),
        avgCost: avgCost.toFixed(4),
        totalCostBasis: totalCostBasis.toFixed(4),
        marketPrice: marketPrice.toFixed(4),
        marketValue: marketValue.toFixed(4),
        unrealizedGain: unrealizedGain.toFixed(4),
        unrealizedGainPercent: unrealizedPercent,
        realizedGain: runningRealizedGain.toFixed(4)
      })

      totalValue = totalValue.plus(marketValue)
      totalCostBasisSum = totalCostBasisSum.plus(totalCostBasis)
      totalUnrealizedGain = totalUnrealizedGain.plus(unrealizedGain)
      totalRealizedGain = totalRealizedGain.plus(runningRealizedGain)
    }
  }

  return {
    holdings: holdings.sort((a, b) => new Big(b.marketValue).minus(a.marketValue).toNumber()),
    totalValue: totalValue.toFixed(4),
    totalCostBasis: totalCostBasisSum.toFixed(4),
    totalUnrealizedGain: totalUnrealizedGain.toFixed(4),
    totalRealizedGain: totalRealizedGain.toFixed(4)
  }
}
