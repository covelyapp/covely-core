import { useDb } from '@/composables/useDb'
import { v4 as uuidv4 } from 'uuid'
import type { CsvMapping, AmountSignConvention } from '@/modules/transactions/importCsvService'

export interface ImportTemplate {
  id: string
  name: string
  delimiter: string
  date_format: string
  has_header_row: boolean
  amount_sign_convention: AmountSignConvention
  column_mapping: CsvMapping
  created_at: string
  updated_at: string
}

export interface CreateImportTemplateInput {
  name: string
  delimiter: string
  date_format: string
  has_header_row: boolean
  amount_sign_convention: AmountSignConvention
  column_mapping: CsvMapping
}

export function createImportTemplatesRepo() {
  const db = useDb()

  async function list(): Promise<ImportTemplate[]> {
    const rows = await db.select<{
      id: string
      name: string
      delimiter: string
      date_format: string
      has_header_row: number
      amount_sign_convention: string
      column_mapping: string
      created_at: string
      updated_at: string
    }>(`SELECT * FROM import_templates ORDER BY name ASC`)

    return rows.map(r => ({
      ...r,
      has_header_row: r.has_header_row === 1,
      amount_sign_convention: r.amount_sign_convention as AmountSignConvention,
      column_mapping: JSON.parse(r.column_mapping) as CsvMapping
    }))
  }

  async function getByName(name: string): Promise<ImportTemplate | null> {
    const rows = await db.select<{
      id: string
      name: string
      delimiter: string
      date_format: string
      has_header_row: number
      amount_sign_convention: string
      column_mapping: string
      created_at: string
      updated_at: string
    }>(`SELECT * FROM import_templates WHERE name = ? LIMIT 1`, [name])

    if (rows.length === 0) return null

    const r = rows[0]
    return {
      ...r,
      has_header_row: r.has_header_row === 1,
      amount_sign_convention: r.amount_sign_convention as AmountSignConvention,
      column_mapping: JSON.parse(r.column_mapping) as CsvMapping
    }
  }

  async function save(input: CreateImportTemplateInput): Promise<void> {
    const now = new Date().toISOString()
    const mappingJson = JSON.stringify(input.column_mapping)

    const existing = await getByName(input.name)

    if (existing) {
      await db.execute(`
        UPDATE import_templates
        SET delimiter = ?, date_format = ?, has_header_row = ?, amount_sign_convention = ?, column_mapping = ?, updated_at = ?
        WHERE id = ?
      `, [
        input.delimiter,
        input.date_format,
        input.has_header_row ? 1 : 0,
        input.amount_sign_convention,
        mappingJson,
        now,
        existing.id
      ])
    } else {
      await db.execute(`
        INSERT INTO import_templates (
          id, name, delimiter, date_format, has_header_row, amount_sign_convention, column_mapping, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `, [
        uuidv4(),
        input.name,
        input.delimiter,
        input.date_format,
        input.has_header_row ? 1 : 0,
        input.amount_sign_convention,
        mappingJson,
        now,
        now
      ])
    }
  }

  async function remove(id: string): Promise<void> {
    await db.execute(`DELETE FROM import_templates WHERE id = ?`, [id])
  }

  return { list, save, remove }
}
