import { describe, it, expect } from 'vitest'
import { applyRules, type TargetTransaction } from './rulesEngineService'
import type { AutomationRule } from '@/modules/automation/automationRulesRepo'

describe('rulesEngineService', () => {
  const mockRules: AutomationRule[] = [
    {
      id: 'rule-1',
      name: 'Woolworths Rule',
      match_field: 'description',
      match_type: 'contains',
      match_value: 'woolworths',
      action_category_id: 'cat-groceries',
      action_merchant_name: 'Woolworths',
      priority: 10,
      is_enabled: 1,
      conditions: [
        { field: 'description', type: 'contains', value: 'woolworths' }
      ],
      apply_to_existing: true,
      created_at: '',
      updated_at: ''
    },
    {
      id: 'rule-2',
      name: 'Netflix Rule',
      match_field: 'description',
      match_type: 'exact',
      match_value: 'netflix.com',
      action_category_id: 'cat-subs',
      action_merchant_name: 'Netflix',
      priority: 5,
      is_enabled: 1,
      conditions: [
        { field: 'description', type: 'exact', value: 'netflix.com' }
      ],
      apply_to_existing: true,
      created_at: '',
      updated_at: ''
    },
    {
      id: 'rule-3',
      name: 'Generic Grocery',
      match_field: 'description',
      match_type: 'starts_with',
      match_value: 'coles',
      action_category_id: 'cat-groceries',
      action_merchant_name: null,
      priority: 1,
      is_enabled: 1,
      conditions: [
        { field: 'description', type: 'starts_with', value: 'coles' }
      ],
      apply_to_existing: true,
      created_at: '',
      updated_at: ''
    }
  ]

  it('matches rules by "contains"', () => {
    const txn: TargetTransaction = { description: 'WOOLWORTHS BALACLAVA', merchant_name: null }
    const res = applyRules(mockRules, txn)
    expect(res.categoryId).toBe('cat-groceries')
    expect(res.merchantName).toBe('Woolworths')
    expect(res.matchedRuleIds).toContain('rule-1')
  })

  it('matches rules by "exact"', () => {
    const txn: TargetTransaction = { description: 'netflix.com', merchant_name: null }
    const res = applyRules(mockRules, txn)
    expect(res.categoryId).toBe('cat-subs')
    expect(res.merchantName).toBe('Netflix')
    expect(res.matchedRuleIds).toContain('rule-2')
  })

  it('matches rules by "starts_with"', () => {
    const txn: TargetTransaction = { description: 'Coles Express Broadway', merchant_name: null }
    const res = applyRules(mockRules, txn)
    expect(res.categoryId).toBe('cat-groceries')
    expect(res.matchedRuleIds).toContain('rule-3')
  })

  it('returns no match for non-matching strings', () => {
    const txn: TargetTransaction = { description: 'Apple Store', merchant_name: null }
    const res = applyRules(mockRules, txn)
    expect(res.categoryId).toBeNull()
    expect(res.matchedRuleIds).toHaveLength(0)
  })

  it('respects rule priority (first match wins a field)', () => {
    // Rule 1 (Woolworths) has priority 10. 
    // Let's add Rule 4 with priority 20 that also matches.
    const rulesWithConflict: AutomationRule[] = [
      { ...mockRules[0], priority: 20, action_category_id: 'cat-priority-high' },
      { ...mockRules[0], priority: 1, action_category_id: 'cat-priority-low' }
    ].sort((a,b) => b.priority - a.priority)

    const txn: TargetTransaction = { description: 'woolworths', merchant_name: null }
    const res = applyRules(rulesWithConflict, txn)
    expect(res.categoryId).toBe('cat-priority-high')
  })

  it('matches rules by "type"', () => {
    const rulesWithType: AutomationRule[] = [
      {
        id: 'rule-type',
        name: 'Income Rule',
        conditions: [{ field: 'type', type: 'exact', value: 'income' }],
        action_category_id: 'cat-income-bonus',
        action_merchant_name: null,
        priority: 1,
        is_enabled: 1,
        created_at: '',
        updated_at: '',
        apply_to_existing: true,
        match_field: 'type',
        match_type: 'exact',
        match_value: 'income'
      }
    ]
    const txn: TargetTransaction = { description: 'Bonus', merchant_name: null, type: 'income' }
    const res = applyRules(rulesWithType, txn)
    expect(res.matchedRuleIds).toContain('rule-type')
    expect(res.categoryId).toBe('cat-income-bonus')
  })
})
