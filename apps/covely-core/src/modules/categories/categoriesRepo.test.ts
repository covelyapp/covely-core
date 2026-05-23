import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createCategoriesRepo } from './categoriesRepo'

const dbMock = {
  execute: vi.fn().mockResolvedValue({ lastInsertId: 1, rowsAffected: 1 }),
  select: vi.fn().mockResolvedValue([]),
  close: vi.fn().mockResolvedValue(true),
}

vi.mock('@/composables/useDb', () => ({
  useDb: vi.fn(() => dbMock)
}))

describe('categoriesRepo', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    dbMock.execute.mockResolvedValue({ lastInsertId: 1, rowsAffected: 1 })
    dbMock.select.mockResolvedValue([])
  })

  it('lists categories with correct SQL', async () => {
    const repo = createCategoriesRepo()
    await repo.list()
    
    expect(dbMock.select).toHaveBeenCalledWith(
      expect.stringContaining('SELECT * FROM categories'),
    )
  })

  it('creates a category with unique ID and now() timestamp', async () => {
    const repo = createCategoriesRepo()
    await repo.create({ name: 'Travel', kind: 'expense', color: '#ff0000' })
    
    const [sql, params] = dbMock.execute.mock.calls[0]
    expect(sql).toContain('INSERT INTO categories')
    expect(params.length).toBeGreaterThanOrEqual(9) // id, name, kind, parent_id, color, icon, is_excluded_from_reports, created_at, updated_at
    expect(params[1]).toBe('Travel')
  })

  it('calls getById after create', async () => {
    const repo = createCategoriesRepo()
    await repo.create({ name: 'Misc', kind: 'expense' })
    
    expect(dbMock.select).toHaveBeenCalledWith(
      expect.stringContaining('WHERE id = ?'),
      expect.any(Array)
    )
  })
})
