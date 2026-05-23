import { ref, h, onMounted } from 'vue'
import { useI18n } from 'vue-i18n'
import { createDiscreteApi, NButton } from 'naive-ui'
import { openUrl } from '@tauri-apps/plugin-opener'

import { usePreferences } from '@/composables/usePreferences'
import { useDb } from '@/composables/useDb'
import { useDataService } from '@/services/dataService'
import { createAccountsRepo } from '@/modules/accounts/accountsRepo'
import { useAuth } from '@/modules/auth/useAuth'
import { useSubscription } from '@/services/subscriptionService'
import { checkForUpdates } from '@/services/updateService'
import { BudgetAlertService } from '@/services/BudgetAlertService'

export function useAppStartup() {
  const { locale: i18nLocale } = useI18n()
  const { preferences, resolvedTheme, autoBackupPath, lastBackupDate, checkForUpdatesEnabled, setPreference, loadPreferences } = usePreferences()
  const dataService = useDataService()
  const { refreshActivity, checkTimeout } = useAuth()
  const { checkLicense, syncLicenseWithServer } = useSubscription()
  const { ensureSchema } = useDb()

  const isAppReady = ref(false)
  const appError = ref<string | null>(null)
  const hasAccounts = ref(true)

  onMounted(async () => {
    try {
      console.log('[App] Initializing database and checking schema...')
      await ensureSchema()
      
      // Load preferences and sync i18n
      await loadPreferences()
      if (preferences.value.app_language) {
        i18nLocale.value = preferences.value.app_language
      }
      
      // Check for updates (Standalone only)
      if (checkForUpdatesEnabled.value) {
        checkForUpdates().then(info => {
          if (info && info.updateAvailable) {
            const { notification } = createDiscreteApi(['notification'], {
              configProviderProps: { theme: resolvedTheme.value }
            })
            
            notification.info({
              title: 'Update Available',
              content: `Covely v${info.latestVersion} is now available!`,
              duration: 15000,
              keepAliveOnHover: true,
              action: () => h(NButton, {
                type: 'primary',
                size: 'small',
                onClick: () => {
                  openUrl('https://covely.ourcrmonline.com')
                }
              }, { default: () => 'Download Update' })
            })
          }
        }).catch(() => {
          // Fail silently
        })
      }
      
      await checkLicense()
      const accountsRepo = createAccountsRepo()
      const list = await accountsRepo.list(true)
      hasAccounts.value = list.length > 0

      if (autoBackupPath.value) {
        const lastDate = lastBackupDate.value ? new Date(lastBackupDate.value).getTime() : 0
        const now = new Date().getTime()
        const dayMs = 24 * 60 * 60 * 1000

        if (now - lastDate > dayMs) {
          const success = await dataService.runAutoBackup(autoBackupPath.value)
          if (success) {
            await setPreference('last_backup_date', new Date().toISOString())
          }
        }
      }

      const events = ['mousedown', 'keydown', 'scroll', 'touchstart', 'mousemove']
      events.forEach(event => {
        window.addEventListener(event, refreshActivity)
      })

      // Sync license when app gains focus (e.g. after returning from Stripe checkout)
      window.addEventListener('focus', () => {
        syncLicenseWithServer().catch(() => {})
      })

      // Start Timeout Checker
      setInterval(checkTimeout, 10000)

      // Initial budget alert check
      BudgetAlertService.checkBudgets().catch(() => {})

      isAppReady.value = true
    } catch (e: any) {
      console.error('[App] Critical initialization error:', e)
      appError.value = e.message || 'An unknown error occurred during database initialization.'
    }
  })

  return {
    isAppReady,
    appError,
    hasAccounts
  }
}
