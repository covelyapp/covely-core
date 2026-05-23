import { useDb } from '@/composables/useDb'
import { invoke } from '@tauri-apps/api/core'
import { writeFile } from '@tauri-apps/plugin-fs'
import { save, open, message } from '@tauri-apps/plugin-dialog'
import { appDataDir, join } from '@tauri-apps/api/path'
import JSZip from 'jszip'
import Papa from 'papaparse'
import { useDemoDataService } from './demoDataService'

import { usePreferences } from '@/composables/usePreferences'

export function useDataService() {
  const db = useDb()
  const { setPreference } = usePreferences()

  async function getDbPath() {
    const dataDir = await appDataDir()
    return await join(dataDir, 'finance.db')
  }

  /**
   * Manual Backup: Copies the database file to a destination
   */
  async function createManualBackup() {
    try {
      const dbPath = await getDbPath()
      const destination = await save({
        title: 'Save Database Backup',
        defaultPath: 'finance_backup.db',
        filters: [{ name: 'SQLite Database', extensions: ['db', 'sqlite'] }]
      })

      if (destination) {
        // Ensure DB is closed/synchronized before encryption
        const { closeDb } = useDb()
        await closeDb()
        
        await invoke('bk_encrypt_db', { 
          sourcePath: dbPath, 
          destPath: destination 
        })
        return true
      }
      return false
    } catch (e) {
      console.error('Backup failed', e)
      throw e
    }
  }

  /**
   * Restore from Backup: Overwrites the database file
   */
  async function restoreFromBackup() {
    try {
      const selected = await open({
        title: 'Select Backup to Restore',
        multiple: false,
        filters: [{ name: 'SQLite Database', extensions: ['db', 'sqlite'] }]
      })

      if (!selected) return false

      const filePath = Array.isArray(selected) ? selected[0] : selected
      const dbPath = await getDbPath()

      // Mandatory Alert
      await message('Warning: This will overwrite ALL your current data. The app will reload after completion.', {
        title: 'Confirm Restoration',
        kind: 'warning'
      })

      const { closeDb } = useDb()
      await closeDb()
      
      await invoke('bk_decrypt_db', { 
        sourcePath: filePath, 
        destPath: dbPath 
      })
      
      // Force reload
      window.location.reload()
      return true
    } catch (e) {
      console.error('Restore failed', e)
      throw e
    }
  }

  /**
   * Full Export: ZIP bundle of CSVs
   */
  async function exportToZip() {
    try {
      const zip = new JSZip()
      
      // Tables to export
      const tables = [
        'accounts',
        'transactions',
        'categories',
        'securities',
        'investment_transactions',
        'automation_rules',
        'preferences'
      ]

      for (const table of tables) {
        const rows = await db.select(`SELECT * FROM ${table}`)
        const csv = Papa.unparse(rows as any)
        zip.file(`${table}.csv`, csv)
      }

      const content = await zip.generateAsync({ type: 'uint8array' })
      const destination = await save({
        title: 'Export Data (ZIP)',
        defaultPath: 'finance_export.zip',
        filters: [{ name: 'ZIP Archive', extensions: ['zip'] }]
      })

      if (destination) {
        await writeFile(destination, content)
        return true
      }
      return false
    } catch (e) {
      console.error('Export failed', e)
      throw e
    }
  }

  /**
   * Reset All Data
   */
  async function resetAllData() {
    try {
      const tables = [
        'recurring_patterns',
        'recurring_candidates',
        'net_worth_snapshots',
        'security_prices',
        'import_batches',
        'investment_transactions',
        'transactions',
        'automation_rules',
        'securities',
        'budgets',
        'accounts',
        'categories'
      ]

      for (const table of tables) {
        await db.execute(`DELETE FROM ${table}`)
      }
      
      // Re-seed predefined categories so the user has a baseline
      const demoService = useDemoDataService()
      await demoService.seedStandardCategories()

      // Important: clear preference cache
      await setPreference('demo_mode', 'false')
      await setPreference('onboarding_completed', 'false')
      
      return true
    } catch (e) {
      console.error('Reset failed', e)
      throw e
    }
  }

  /**
   * Seed Demo Data
   */
  async function seedDemoData() {
    const demoService = useDemoDataService()
    await demoService.seedDemoData()
    await setPreference('demo_mode', 'true')
    await setPreference('onboarding_completed', 'true')
    return true
  }

  /**
   * Auto Backup: Runs in background if path is set
   */
  async function runAutoBackup(folderPath: string) {
    try {
      const dbPath = await getDbPath()
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
      const fileName = `finance_auto_backup_${timestamp}.db`
      const destination = await join(folderPath, fileName)
      
      // Ensure DB is closed/synchronized before encryption
      const { closeDb } = useDb()
      await closeDb()

      await invoke('bk_encrypt_db', { 
        sourcePath: dbPath, 
        destPath: destination 
      })
      return true
    } catch (e) {
      console.error('Auto backup failed', e)
      return false
    }
  }

  return {
    createManualBackup,
    restoreFromBackup,
    exportToZip,
    resetAllData,
    seedDemoData,
    getDbPath,
    runAutoBackup
  }
}
