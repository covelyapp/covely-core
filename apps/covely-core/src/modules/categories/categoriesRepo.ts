import { useDb } from '@/composables/useDb'
import { v4 as uuidv4 } from 'uuid'

export interface Category {
  id: string
  name: string
  kind: 'income' | 'expense' | 'transfer'
  parent_id: string | null
  color: string | null
  icon: string | null
  is_excluded_from_reports: boolean
  rollover_enabled: boolean
  rollover_cap: string
  created_at: string
  updated_at: string
}

export interface CreateCategoryInput {
  name: string
  kind: 'income' | 'expense' | 'transfer'
  parent_id?: string | null
  color?: string | null
  icon?: string | null
  is_excluded_from_reports?: boolean
  rollover_enabled?: boolean
  rollover_cap?: string
}

export interface UpdateCategoryInput {
  name: string
  kind: 'income' | 'expense' | 'transfer'
  parent_id?: string | null
  color?: string | null
  icon?: string | null
  is_excluded_from_reports?: boolean
  rollover_enabled?: boolean
  rollover_cap?: string
}

export function createCategoriesRepo() {
  const db = useDb()

  async function list(): Promise<Category[]> {
    const rows = await db.select<any>(`SELECT * FROM categories ORDER BY kind ASC, parent_id ASC, name ASC`)
    return rows.map((r: any) => ({
      ...r,
      is_excluded_from_reports: r.is_excluded_from_reports === 1,
      rollover_enabled: (r.rollover_enabled ?? 0) === 1,
      rollover_cap: r.rollover_cap ?? '0.0000'
    }))
  }

  async function getById(id: string): Promise<Category | null> {
    const rows = await db.select<any>(`SELECT * FROM categories WHERE id = ? LIMIT 1`, [id])
    if (!rows[0]) return null
    return {
      ...rows[0],
      is_excluded_from_reports: rows[0].is_excluded_from_reports === 1,
      rollover_enabled: (rows[0].rollover_enabled ?? 0) === 1,
      rollover_cap: rows[0].rollover_cap ?? '0.0000'
    }
  }

  async function create(input: CreateCategoryInput): Promise<Category | null> {
    const now = new Date().toISOString()
    const id = uuidv4()

    await db.execute(
      `
      INSERT INTO categories (id, name, kind, parent_id, color, icon, is_excluded_from_reports, rollover_enabled, rollover_cap, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `,
      [
        id,
        input.name,
        input.kind,
        input.parent_id ?? null,
        input.color ?? null,
        input.icon ?? null,
        input.is_excluded_from_reports ? 1 : 0,
        input.rollover_enabled ? 1 : 0,
        input.rollover_cap ?? '0.0000',
        now,
        now,
      ]
    )

    return getById(id)
  }

  async function update(id: string, input: UpdateCategoryInput): Promise<Category | null> {
    const now = new Date().toISOString()

    await db.execute(
      `
      UPDATE categories
      SET name = ?, kind = ?, parent_id = ?, color = ?, icon = ?, is_excluded_from_reports = ?, rollover_enabled = ?, rollover_cap = ?, updated_at = ?
      WHERE id = ?
      `,
      [
        input.name,
        input.kind,
        input.parent_id ?? null,
        input.color ?? null,
        input.icon ?? null,
        input.is_excluded_from_reports ? 1 : 0,
        input.rollover_enabled ? 1 : 0,
        input.rollover_cap ?? '0.0000',
        now,
        id,
      ]
    )

    return getById(id)
  }

  async function remove(id: string, targetCategoryId?: string | null): Promise<void> {
    const childRows = await db.select<{ count: number }>(`SELECT COUNT(*) as count FROM categories WHERE parent_id = ?`, [id])
    if ((childRows[0]?.count ?? 0) > 0) {
      throw new Error('Cannot delete category because it has subcategories. Reassign or delete them first.')
    }

    const txnRows = await db.select<{ count: number }>(`SELECT COUNT(*) as count FROM transactions WHERE category_id = ?`, [id])
    if ((txnRows[0]?.count ?? 0) > 0) {
      if (targetCategoryId === undefined) {
         throw new Error('Cannot delete category without reassigning its transactions.')
      } else {
         // Reassign to new category (null is allowed if we explicitly want to uncategorise, but let's assume UI handles it)
         await db.execute(`UPDATE transactions SET category_id = ? WHERE category_id = ?`, [targetCategoryId, id])
      }
    }

    await db.execute(`DELETE FROM categories WHERE id = ?`, [id])
  }

  async function getTransactionCount(id: string): Promise<number> {
    const rows = await db.select<{ count: number }>(`SELECT COUNT(*) as count FROM transactions WHERE category_id = ?`, [id])
    return rows[0]?.count ?? 0
  }

  async function getChildCategoryCount(id: string): Promise<number> {
    const rows = await db.select<{ count: number }>(`SELECT COUNT(*) as count FROM categories WHERE parent_id = ?`, [id])
    return rows[0]?.count ?? 0
  }

  async function search(query: string): Promise<Category[]> {
    const pattern = `%${query}%`
    const rows = await db.select<any>(
      `SELECT * FROM categories WHERE name LIKE ? ORDER BY name ASC LIMIT 20`,
      [pattern]
    )
    return rows.map((r: any) => ({
      ...r,
      is_excluded_from_reports: r.is_excluded_from_reports === 1,
      rollover_enabled: (r.rollover_enabled ?? 0) === 1,
      rollover_cap: r.rollover_cap ?? '0.0000'
    }))
  }

  return { list, getById, create, update, remove, getTransactionCount, getChildCategoryCount, search }
}
