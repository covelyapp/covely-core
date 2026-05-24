import { useDb } from '@/composables/useDb'
import { v4 as uuidv4 } from 'uuid'

export interface ImportBatch {
  id: string
  source_name: string
  file_name: string
  imported_at: string
  row_count: number
  notes: string | null
  metadata: Record<string, any> | null
}

export interface CreateImportBatchInput {
  source_name: string
  file_name: string
  row_count: number
  notes?: string | null
  metadata?: Record<string, any> | null
}

export function createImportBatchesRepo() {
  const db = useDb()

  // Helper to map DB row back to JS object
  function mapRow(row: any): ImportBatch {
    let parsedMetadata = null
    if (row.metadata) {
      try {
        parsedMetadata = JSON.parse(row.metadata)
      } catch (e) {
        // ignore parsing errors
      }
    }
    return {
      ...row,
      metadata: parsedMetadata
    }
  }

  async function create(input: CreateImportBatchInput): Promise<ImportBatch> {
    const now = new Date().toISOString()
    const id = uuidv4()

    await db.execute(
      `
      INSERT INTO import_batches (id, source_name, file_name, imported_at, row_count, notes, metadata)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      `,
      [
        id,
        input.source_name,
        input.file_name,
        now,
        input.row_count,
        input.notes ?? null,
        input.metadata ? JSON.stringify(input.metadata) : null,
      ]
    )

    return {
      id,
      source_name: input.source_name,
      file_name: input.file_name,
      imported_at: now,
      row_count: input.row_count,
      notes: input.notes ?? null,
      metadata: input.metadata ?? null,
    }
  }

  async function getById(id: string): Promise<ImportBatch | null> {
    const rows = await db.select<any>(
      `SELECT * FROM import_batches WHERE id = ? LIMIT 1`,
      [id]
    )
    return rows[0] ? mapRow(rows[0]) : null
  }

  async function list(): Promise<ImportBatch[]> {
    const rows = await db.select<any>(
      `SELECT * FROM import_batches ORDER BY imported_at DESC`
    )
    return rows.map(mapRow)
  }

  async function remove(id: string): Promise<void> {
    // Delete standard transactions associated with the batch
    await db.execute(`DELETE FROM transactions WHERE import_batch_id = ?`, [id])
    
    // Delete investment transactions associated with the batch
    // Since investment_transactions does not have an import_batch_id column yet,
    // we injected it into the notes field during import: "[Import Batch: id]"
    await db.execute(`DELETE FROM investment_transactions WHERE notes LIKE ?`, [`%[Import Batch: ${id}]%`])
    
    // Delete the batch itself
    await db.execute(`DELETE FROM import_batches WHERE id = ?`, [id])
  }

  return { create, getById, list, remove }
}
