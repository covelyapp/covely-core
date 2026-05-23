import type { AutomationRule } from '@/modules/automation/automationRulesRepo'
import { createTransactionsRepo } from '@/modules/transactions/transactionsRepo'

export interface TargetTransaction {
  description: string | null
  merchant_name: string | null
  amount?: string | number | null
  type?: string | null
}

export interface RuleMatchResult {
  categoryId: string | null
  merchantName: string | null
  matchedRuleIds: string[]
}

/**
 * Applies a list of automation rules (already sorted by priority)
 * against a target transaction. Returns the resulting category and merchant,
 * and the IDs of any rules that matched.
 *
 * It processes rules in order. The first rule to set a category wins that field.
 * The first rule to set a merchant wins that field.
 */
export function applyRules(rules: AutomationRule[], target: TargetTransaction): RuleMatchResult {
  let categoryId: string | null = null
  let merchantName: string | null = null
  const matchedRuleIds: string[] = []

    const desc = (target.description ?? '').toLowerCase()
    const merch = (target.merchant_name ?? '').toLowerCase()
    
    let rawAmount = target.amount ? parseFloat(target.amount.toString()) : 0
    // Heuristic: if it's an expense and positive, treat as negative for comparison 
    // to allow rules like "Amount < 0" to work consistently across imports and DB.
    if (target.type === 'expense' && rawAmount > 0) {
      rawAmount = -rawAmount
    }
  
    for (const rule of rules) {
      // If we've already set everything this rule could possibly set, skip evaluating it to save time
      if (!rule.action_category_id && !rule.action_merchant_name) continue
      if (categoryId && merchantName) break
  
      const isMatch = rule.conditions.every(cond => {
        if (cond.field === 'amount') {
          if (target.amount === undefined || target.amount === null) return false
          const threshold = parseFloat(String(cond.value) || '0')
          if (cond.type === 'greater_than') return rawAmount > threshold
          if (cond.type === 'less_than') return rawAmount < threshold
          return false
        }

        if (cond.field === 'type') {
          const matchVal = String(cond.value || '').toLowerCase()
          return (target.type || '').toLowerCase() === matchVal
        }

      const fieldVal = cond.field === 'merchant_name' ? merch : desc
      const matchVal = String(cond.value || '').toLowerCase()

      switch (cond.type) {
        case 'exact': return fieldVal === matchVal
        case 'starts_with': return fieldVal.startsWith(matchVal)
        case 'contains': return fieldVal.includes(matchVal)
        default: return false
      }
    })

    if (isMatch) {
      let applied = false
      if (!categoryId && rule.action_category_id) {
        categoryId = rule.action_category_id
        applied = true
      }
      if (!merchantName && rule.action_merchant_name) {
        merchantName = rule.action_merchant_name
        applied = true
      }
      if (applied) {
        matchedRuleIds.push(rule.id)
      }
    }
  }

  return { categoryId, merchantName, matchedRuleIds }
}

/**
 * Applies a single rule to all existing transactions that match it,
 * updating their category or merchant name as specified by the rule.
 * Only applies if the transaction is uncategorised (for category actions)
 * or has no merchant (for merchant actions), UNLESS explicitly instructed to override.
 *
 * For MVP, we will only apply to rows that DO NOT have the field set already,
 * to avoid accidentally destroying user curations.
 */
export async function applyRuleToExisting(rule: AutomationRule): Promise<number> {
  const repo = createTransactionsRepo()
  
  // This is a simplified approach: fetch all transactions and update in JS.
  // A pure SQL approach would be faster but harder to express generically across SQLite
  // with the contains/starts_with logic.
  // To avoid fetching thousands of unrelated rows, we'll offload the `LIKE` to DB
  
  // Wait, if search_query looks in both, we might get too many, but `applyRules` filters them precisely in JS.
  const rows = await repo.list({ search_query: String(rule.match_value) })

  let updateCount = 0
  for (const txn of rows) {
    const res = applyRules([rule], txn)
    if (res.matchedRuleIds.length > 0) {
      let needsUpdate = false
      const updatePayload: any = {}
      
      // Safe apply: only override if the field is currently null
      if (res.categoryId && !txn.category_id) {
        updatePayload.category_id = res.categoryId
        needsUpdate = true
      }
      if (res.merchantName && !txn.merchant_name) {
        updatePayload.merchant_name = res.merchantName
        needsUpdate = true
      }

      if (needsUpdate) {
        await repo.update(txn.id, {
          ...txn,
          ...updatePayload
        } as any)
        updateCount++
      }
    }
  }

  return updateCount
}
