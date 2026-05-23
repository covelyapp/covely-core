import { vi } from 'vitest'

/**
 * A mock database implementation that can be used to verify SQL queries
 * and provide mock results during unit tests.
 */
export const createDbMock = () => {
  return {
    execute: vi.fn().mockResolvedValue({ lastInsertId: 1, rowsAffected: 1 }),
    select: vi.fn().mockResolvedValue([]),
    close: vi.fn().mockResolvedValue(true),
  }
}

// Automatically mock the useDb composable
vi.mock('@/composables/useDb', () => ({
  useDb: vi.fn(() => createDbMock())
}))
