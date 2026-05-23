import { vi } from 'vitest'

// Global mocks for Tauri APIs that might be imported in tested files
vi.mock('@tauri-apps/api', () => ({
  invoke: vi.fn(),
}))

vi.mock('@tauri-apps/plugin-sql', () => ({
  default: {
    load: vi.fn(),
  },
}))

vi.mock('@tauri-apps/plugin-http', () => ({
  fetch: vi.fn(),
}))
