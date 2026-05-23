import { isPermissionGranted, requestPermission, sendNotification } from '@tauri-apps/plugin-notification'
import { createBudgetsRepo } from '@/modules/budgets/budgetsRepo'
import { useDb } from '@/composables/useDb'
import { usePreferences } from '@/composables/usePreferences'
import Big from 'big.js'

export const BudgetAlertService = {
  async checkBudgets() {
    const { enableBudgetAlerts } = usePreferences()
    if (!enableBudgetAlerts.value) {
      console.log('[BudgetAlertService] Alerts are disabled in preferences.')
      return
    }

    console.log('[BudgetAlertService] Checking budgets for alerts...')
    
    // 1. Ensure we have permission for notifications
    let permissionGranted = await isPermissionGranted()
    if (!permissionGranted) {
      const permission = await requestPermission()
      permissionGranted = permission === 'granted'
    }
    if (!permissionGranted) {
      console.warn('[BudgetAlertService] Notification permission denied.')
      return
    }

    const now = new Date()
    const currentYM = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    
    const repo = createBudgetsRepo()
    const db = useDb()
    
    try {
      const { rows } = await repo.list(currentYM)
      
      for (const row of rows) {
        if (!row.id || new Big(row.effective_budget || 0).lte(0)) continue

        const variance = row.variance_pct ?? 0
        
        // Get last notified pct from DB
        const budgetData = await db.select<{ last_notified_pct: number }>(`
          SELECT last_notified_pct FROM budgets WHERE id = ?
        `, [row.id])
        
        const lastNotified = budgetData[0]?.last_notified_pct ?? 0
        let newNotifyPct = lastNotified

        // Thresholds: 120%, 100%, 80%
        if (variance >= 120 && lastNotified < 120) {
          sendNotification({
            title: 'Budget Alert: Critical',
            body: `You have exceeded your ${row.category_name} budget by over 20%!`,
          })
          newNotifyPct = 120
        } else if (variance >= 100 && lastNotified < 100) {
          sendNotification({
            title: 'Budget Alert: Exceeded',
            body: `You have reached your ${row.category_name} budget limit.`,
          })
          newNotifyPct = 100
        } else if (variance >= 80 && lastNotified < 80) {
          sendNotification({
            title: 'Budget Alert: Approaching',
            body: `You have used 80% of your ${row.category_name} budget.`,
          })
          newNotifyPct = 80
        }

        if (newNotifyPct > lastNotified) {
          await db.execute(`
            UPDATE budgets SET last_notified_pct = ? WHERE id = ?
          `, [newNotifyPct, row.id])
        }
      }
    } catch (e: any) {
      const msg = String(e)
      if (msg.includes('no such column')) {
        console.log('[BudgetAlertService] Skipping check: Database schema is being updated...')
      } else {
        console.error('[BudgetAlertService] Failed to check budgets:', e)
      }
    }
  }
}
