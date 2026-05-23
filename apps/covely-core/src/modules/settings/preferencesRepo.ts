import { useDb } from '@/composables/useDb'

export interface Preference {
  key: string
  value: string
  updated_at: string
}

export function createPreferencesRepo() {
  const db = useDb()

  async function get(key: string, defaultValue: string): Promise<string> {
    const rows = await db.select<Preference>(`SELECT value FROM preferences WHERE key = ?`, [key])
    return rows[0]?.value ?? defaultValue
  }

  async function set(key: string, value: string): Promise<void> {
    await db.execute(
      `INSERT INTO preferences (key, value, updated_at) 
       VALUES (?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`,
      [key, value]
    )
  }

  async function list(): Promise<Record<string, string>> {
    const rows = await db.select<Preference>(`SELECT key, value FROM preferences`)
    const prefs: Record<string, string> = {}
    for (const r of rows) {
      prefs[r.key] = r.value
    }
    return prefs
  }

  return { get, set, list }
}
