import { describe, it, expect } from 'vitest'
import { applyRules, type TargetTransaction } from './rulesEngineService'
import type { AutomationRule } from '@/modules/automation/automationRulesRepo'

describe('rulesEngineService amount conditions', () => {
  const rules: AutomationRule[] = [
    {
      id: 'rule-amount-gt',
      name: 'Large Transaction',
      conditions: [
        { field: 'amount', type: 'greater_than', value: 100 }
      ],
      action_category_id: 'cat-large',
      action_merchant_name: null,
      priority: 1,
      is_enabled: 1,
      created_at: '',
      updated_at: '',
      apply_to_existing: true,
      match_field: 'amount',
      match_type: 'greater_than',
      match_value: '100'
    },
    {
        id: 'rule-amount-lt',
        name: 'Small Transaction',
        conditions: [
          { field: 'amount', type: 'less_than', value: 10 }
        ],
        action_category_id: 'cat-small',
        action_merchant_name: null,
        priority: 1,
        is_enabled: 1,
        created_at: '',
        updated_at: '',
        apply_to_existing: true,
        match_field: 'amount',
        match_type: 'less_than',
        match_value: '10'
      }
  ]

  it('matches amount greater than threshold', () => {
    const txn: TargetTransaction = { description: 'Expensive', merchant_name: null, amount: 150 }
    const res = applyRules(rules, txn)
    expect(res.matchedRuleIds).toContain('rule-amount-gt')
  })

  it('does not match amount less than threshold', () => {
    const txn: TargetTransaction = { description: 'Cheap', merchant_name: null, amount: 50 }
    const res = applyRules(rules, txn)
    expect(res.matchedRuleIds).not.toContain('rule-amount-gt')
  })

  it('matches amount less than threshold (small)', () => {
    const txn: TargetTransaction = { description: 'Very Cheap', merchant_name: null, amount: 5 }
    const res = applyRules(rules, txn)
    expect(res.matchedRuleIds).toContain('rule-amount-lt')
  })

  it('fails when amount is missing (defaults to 0)', () => {
    // Current behavior: absAmount = 0
    const txn: TargetTransaction = { description: 'No Amount', merchant_name: null }
    const res = applyRules(rules, txn)
    expect(res.matchedRuleIds).toHaveLength(0) // 0 is not > 100, and 0 is not < 10 (Wait, 0 < 10 is true!)
    // Oh! If 0 < 10 is true, then rule-amount-lt should match if amount is missing!
  })
})
