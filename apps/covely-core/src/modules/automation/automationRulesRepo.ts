import { useDb } from '@/composables/useDb'
import { v4 as uuidv4 } from 'uuid'

export type MatchType = 'contains' | 'starts_with' | 'exact' | 'greater_than' | 'less_than'
export type MatchField = 'description' | 'merchant_name' | 'amount' | 'type'

export interface RuleCondition {
  field: MatchField
  type: MatchType
  value: string | number
}

export interface AutomationRule {
  id: string
  name: string | null
  priority: number
  conditions: RuleCondition[]
  // Legacy fields for backward compatibility
  match_field: MatchField
  match_type: MatchType
  match_value: string
  action_category_id: string | null
  action_merchant_name: string | null
  apply_to_existing: boolean
  is_enabled: number // 0 or 1
  created_at: string
  updated_at: string
}

export interface CreateAutomationRuleInput {
  name?: string | null
  priority?: number
  conditions: RuleCondition[]
  action_category_id?: string | null
  action_merchant_name?: string | null
  apply_to_existing?: boolean
  is_enabled?: number
}

export interface UpdateAutomationRuleInput extends CreateAutomationRuleInput {}

export function createAutomationRulesRepo() {
  const db = useDb()

  function mapRow(r: any): AutomationRule {
    if (!r) return null as any // Defensive check
    let conditions: RuleCondition[] = []
    try {
      if (r.conditions_json) {
        conditions = JSON.parse(r.conditions_json)
      } else {
        // Fallback for rules created before the migration
        conditions = [{
          field: (r.match_field || 'description') as MatchField,
          type: (r.match_type || 'contains') as MatchType,
          value: r.match_value || ''
        }]
      }
    } catch (e) {
      console.error('Failed to parse conditions_json', e)
      // Populate with at least one empty condition to avoid destructuring errors later
      conditions = [{ field: 'description', type: 'contains', value: '' }]
    }

    return {
      ...r,
      conditions,
      match_field: r.match_field as MatchField,
      match_type: r.match_type as MatchType,
      apply_to_existing: r.apply_to_existing === 1,
      is_enabled: r.is_enabled ?? 1
    }
  }

  async function list(): Promise<AutomationRule[]> {
    const rows = await db.select<any>(`SELECT * FROM automation_rules ORDER BY priority DESC, created_at DESC`)
    return rows.map(mapRow)
  }

  async function getById(id: string): Promise<AutomationRule | null> {
    const rows = await db.select<any>(`SELECT * FROM automation_rules WHERE id = ? LIMIT 1`, [id])
    if (rows.length === 0) return null
    return mapRow(rows[0])
  }

  async function create(input: CreateAutomationRuleInput): Promise<AutomationRule | null> {
    const now = new Date().toISOString()
    const id = uuidv4()

    // For backward compatibility, we populate the legacy columns with the first condition if available
    const firstCond = input.conditions[0] || { field: 'description', type: 'contains', value: '' }

    await db.execute(`
      INSERT INTO automation_rules (
        id, name, priority, match_field, match_type, match_value,
        conditions_json,
        action_category_id, action_merchant_name, apply_to_existing,
        is_enabled,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      id,
      input.name ?? null,
      input.priority ?? 0,
      firstCond.field,
      firstCond.type,
      firstCond.value,
      JSON.stringify(input.conditions),
      input.action_category_id ?? null,
      input.action_merchant_name ?? null,
      input.apply_to_existing ? 1 : 0,
      input.is_enabled ?? 1,
      now,
      now
    ])

    return getById(id)
  }

  async function update(id: string, input: UpdateAutomationRuleInput): Promise<AutomationRule | null> {
    const now = new Date().toISOString()
    const firstCond = input.conditions[0] || { field: 'description', type: 'contains', value: '' }

    await db.execute(`
      UPDATE automation_rules
      SET name = ?, priority = ?, match_field = ?, match_type = ?, match_value = ?,
          conditions_json = ?,
          action_category_id = ?, action_merchant_name = ?, apply_to_existing = ?,
          is_enabled = ?,
          updated_at = ?
      WHERE id = ?
    `, [
      input.name ?? null,
      input.priority ?? 0,
      firstCond.field,
      firstCond.type,
      firstCond.value,
      JSON.stringify(input.conditions),
      input.action_category_id ?? null,
      input.action_merchant_name ?? null,
      input.apply_to_existing ? 1 : 0,
      input.is_enabled ?? 1,
      now,
      id
    ])

    return getById(id)
  }

  async function remove(id: string): Promise<void> {
    await db.execute(`DELETE FROM automation_rules WHERE id = ?`, [id])
  }

  return { list, getById, create, update, remove }
}

/**
 * Checks if a proposed rule already exists in the provided list.
 * Two rules are identical if they have the same conditions (order independent)
 * and the same resulting actions (category and merchant name).
 */
export function findDuplicateRule(
  existing: AutomationRule[],
  input: CreateAutomationRuleInput,
  excludeId?: string
): AutomationRule | null {
  // 1. Prepare input conditions for comparison (sorted by field, then type, then value)
  const inputSorted = [...input.conditions]
    .filter(c => c.value !== null && c.value !== '')
    .sort((a, b) => `${a.field}:${a.type}:${a.value}`.localeCompare(`${b.field}:${b.type}:${b.value}`))

  for (const rule of existing) {
    if (excludeId && rule.id === excludeId) continue

    // Compare actions
    if (rule.action_category_id !== (input.action_category_id || null)) continue
    if ((rule.action_merchant_name || null) !== (input.action_merchant_name || null)) continue

    // Compare conditions count
    if (rule.conditions.length !== inputSorted.length) continue

    // Compare conditions content
    const ruleSorted = [...rule.conditions]
      .sort((a, b) => `${a.field}:${a.type}:${a.value}`.localeCompare(`${b.field}:${b.type}:${b.value}`))

    const isMatch = ruleSorted.every((c, idx) => {
      const ic = inputSorted[idx]
      return c.field === ic.field && c.type === ic.type && String(c.value) === String(ic.value)
    })

    if (isMatch) return rule
  }

  return null
}
