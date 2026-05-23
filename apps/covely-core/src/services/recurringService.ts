import { createTransactionsRepo, type Transaction } from '@/modules/transactions/transactionsRepo'
import { createRecurringRepo, type RecurringFrequency, type RecurringPattern, type RecurringCandidate } from '@/modules/recurring/recurringRepo'

export interface UpcomingBill extends RecurringPattern {
  daysUntil: number
  isOverdue: boolean
}

export function createRecurringService() {
  const txnRepo = createTransactionsRepo()
  const recurringRepo = createRecurringRepo()

  /**
   * Scans history to find repeating payment patterns.
   * Logic:
   * 1. Group by normalized payee.
   * 2. Analyze date intervals (mode).
   * 3. Check amount stability.
   */
  async function detectPatterns() {
    const allTxns = await txnRepo.list({ 
      type: 'expense', 
      limit: 10000,
      from_date: getMonthsAgo(12) 
    })

    const existingPatterns = await recurringRepo.listPatterns(false)
    const existingPayees = new Set(existingPatterns.map(p => normalizePayee(p.payee)))

    const groups = groupByPayee(allTxns)
    const candidates: Omit<RecurringCandidate, 'id' | 'created_at' | 'is_ignored'>[] = []

    for (const [payee, txns] of Object.entries(groups)) {
      if (existingPayees.has(normalizePayee(payee))) continue // Skip already added patterns
      if (txns.length < 3) continue // Need at least 3 points to detect a pattern

      // Sort chronological
      txns.sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))

      const analysis = analyzeSequence(txns)
      if (analysis && analysis.confidence > 0.6) {
        candidates.push({
          payee,
          amount_cents: analysis.amount_cents,
          frequency: analysis.frequency,
          confidence: analysis.confidence,
          last_date: txns[txns.length - 1].occurred_on,
          reason: analysis.reason
        })
      }
    }

    await recurringRepo.bulkCreateCandidates(candidates)
  }

  /**
   * Retrieves active patterns and calculates upcoming occurrences.
   */
  async function getUpcomingBills(daysWindow = 30): Promise<UpcomingBill[]> {
    const patterns = await recurringRepo.listPatterns(true)
    const today = new Date().toISOString().split('T')[0]
    const windowDate = getDatePlusDays(today, daysWindow)

    const upcoming: UpcomingBill[] = []

    for (const p of patterns) {
      if (p.next_date <= windowDate) {
        const daysUntil = getDaysBetween(today, p.next_date)
        upcoming.push({
          ...p,
          daysUntil,
          isOverdue: daysUntil < 0
        })
      }
    }

    return upcoming.sort((a, b) => a.next_date.localeCompare(b.next_date))
  }

  // ── Private Helpers ────────────────────────────────────────────────────────

  function getMonthsAgo(months: number): string {
    const d = new Date()
    d.setMonth(d.getMonth() - months)
    return d.toISOString().split('T')[0]
  }

  function getDatePlusDays(dateStr: string, days: number): string {
    const d = new Date(dateStr)
    d.setDate(d.getDate() + days)
    return d.toISOString().split('T')[0]
  }

  function getDaysBetween(d1: string, d2: string): number {
    const t1 = new Date(d1).getTime()
    const t2 = new Date(d2).getTime()
    return Math.round((t2 - t1) / (1000 * 60 * 60 * 24))
  }

  function groupByPayee(txns: Transaction[]): Record<string, Transaction[]> {
    const map: Record<string, Transaction[]> = {}
    txns.forEach(t => {
      const name = normalizePayee(t.merchant_name || t.description || 'Unknown')
      if (!map[name]) map[name] = []
      map[name].push(t)
    })
    return map
  }

  function normalizePayee(name: string): string {
    return name
      .replace(/[0-9]{4,}/g, '') // Remove long numbers/IDs
      .replace(/\s+/g, ' ')
      .trim()
  }

  function analyzeSequence(txns: Transaction[]) {
    const intervals: number[] = []
    const amounts: number[] = []

    for (let i = 1; i < txns.length; i++) {
      intervals.push(getDaysBetween(txns[i - 1].occurred_on, txns[i].occurred_on))
      // Use absolute cents for analysis
      amounts.push(Math.abs(Math.round(parseFloat(txns[i].amount) * 100)))
    }

    const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length
    const avgAmount = amounts.reduce((a, b) => a + b, 0) / amounts.length
    
    // Check amount variance
    const amountVariance = Math.max(...amounts) - Math.min(...amounts)
    const isAmountStable = amountVariance / avgAmount < 0.1 // 10% variance allowed

    let frequency: RecurringFrequency | null = null
    let confidence = 0
    let reason = ''

    if (avgInterval >= 27 && avgInterval <= 32) {
      frequency = 'monthly'
      confidence = 0.8
      reason = `Consistent monthly pattern (${Math.round(avgInterval)} days)`
    } else if (avgInterval >= 13 && avgInterval <= 15) {
      frequency = 'biweekly'
      confidence = 0.7
      reason = 'Bi-weekly pattern detected'
    } else if (avgInterval >= 6 && avgInterval <= 8) {
      frequency = 'weekly'
      confidence = 0.6
      reason = 'Weekly pattern detected'
    } else if (avgInterval >= 360 && avgInterval <= 370) {
      frequency = 'annual'
      confidence = 0.9
      reason = 'Annual subscription detected'
    }

    if (!frequency || !isAmountStable) return null

    // Boost confidence for more occurrences
    confidence += (txns.length - 3) * 0.05
    confidence = Math.min(confidence, 0.99)

    return {
      frequency,
      amount_cents: Math.round(avgAmount),
      confidence,
      reason
    }
  }

  function calculateNextOccurrence(lastDate: string, freq: string): string {
    const today = new Date().toISOString().split('T')[0]
    let d = new Date(lastDate)
    
    const next = (date: Date) => {
      if (freq === 'weekly') date.setDate(date.getDate() + 7)
      else if (freq === 'biweekly') date.setDate(date.getDate() + 14)
      else if (freq === 'monthly') date.setMonth(date.getMonth() + 1)
      else if (freq === 'quarterly') date.setMonth(date.getMonth() + 3)
      else if (freq === 'annual') date.setFullYear(date.getFullYear() + 1)
      return date
    }

    d = next(d)
    
    let safety = 0
    while (d.toISOString().split('T')[0] < today && safety < 50) {
      d = next(d)
      safety++
    }

    return d.toISOString().split('T')[0]
  }

  /**
   * Reconciles active patterns against newly imported transactions.
   * If a pattern match is found in the recent transactions, it advances the next_date.
   */
  async function reconcilePatterns() {
    const patterns = await recurringRepo.listPatterns(true)
    if (patterns.length === 0) return

    // Get recent expenses to check against
    const recentTxns = await txnRepo.list({
      type: 'expense',
      limit: 1000,
      from_date: getMonthsAgo(3)
    })

    const groups = groupByPayee(recentTxns)

    for (const pattern of patterns) {
      const normalizedPatternPayee = normalizePayee(pattern.payee)
      const matchedTxns = groups[normalizedPatternPayee]

      if (matchedTxns && matchedTxns.length > 0) {
        // Sort chronologically
        matchedTxns.sort((a, b) => a.occurred_on.localeCompare(b.occurred_on))
        const mostRecentTxn = matchedTxns[matchedTxns.length - 1]

        // Only update if the transaction is newer than the pattern's current last_date
        if (mostRecentTxn.occurred_on > pattern.last_date) {
          const nextDate = calculateNextOccurrence(mostRecentTxn.occurred_on, pattern.frequency)
          
          await recurringRepo.updatePattern(pattern.id, {
            last_date: mostRecentTxn.occurred_on,
            next_date: nextDate
          })
        }
      }
    }
  }

  return {
    detectPatterns,
    getUpcomingBills,
    calculateNextOccurrence,
    reconcilePatterns
  }
}
