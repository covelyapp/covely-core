import { ref, computed } from 'vue'
import { createPreferencesRepo } from '@/modules/settings/preferencesRepo'
import { darkTheme, type GlobalTheme } from 'naive-ui'

// Global reactive state
const preferences = ref<Record<string, string>>({
  currency: 'AUD',
  locale: 'en-AU',
  theme: 'system',
  date_format: 'dd/MM/yyyy',
  number_format: 'auto',
  last_backup_date: '',
  auto_backup_path: '',
  onboarding_completed: 'false',
  demo_mode: 'false',
  app_tier: 'free',
  auth_pin_hash: '',
  auth_timeout_ms: '300000',
  auth_biometric_enabled: 'false',
  auth_biometric_preferred: 'true',
  user_name: 'User',
  app_language: 'en',
  base_currency: 'AUD',
  exchange_rates: '{}',
  enable_budget_alerts: 'true',
  menu_style: 'modern',
  check_for_updates: 'true'
})

const isSystemDark = ref(window.matchMedia('(prefers-color-scheme: dark)').matches)

// Listen for system theme changes
window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
  isSystemDark.value = e.matches
})

export function usePreferences() {
  const repo = createPreferencesRepo()

  async function loadPreferences() {
    const data = await repo.list()
    preferences.value = { ...preferences.value, ...data }
  }

  async function updatePreference(key: string, value: string) {
    preferences.value[key] = value
    await repo.set(key, value)
  }

  const resolvedTheme = computed<GlobalTheme | null>(() => {
    const val = preferences.value.theme
    if (val === 'dark') return darkTheme
    if (val === 'light') return null
    // system
    return isSystemDark.value ? darkTheme : null
  })

  const currency = computed(() => preferences.value.currency)
  const locale = computed(() => preferences.value.locale)
  const dateFormat = computed(() => preferences.value.date_format)
  const theme = computed(() => preferences.value.theme)
  const lastBackupDate = computed(() => preferences.value.last_backup_date)
  const autoBackupPath = computed(() => preferences.value.auto_backup_path)
  const userName = computed(() => preferences.value.user_name || 'User')
  const baseCurrency = computed(() => preferences.value.base_currency || 'AUD')
  const menuStyle = computed(() => preferences.value.menu_style || 'modern')
  const enableBudgetAlerts = computed(() => preferences.value.enable_budget_alerts !== 'false')
  const checkForUpdatesEnabled = computed(() => preferences.value.check_for_updates !== 'false')
  const exchangeRates = computed<Record<string, number>>(() => {
    try {
      return JSON.parse(preferences.value.exchange_rates || '{}')
    } catch {
      return {}
    }
  })

  function getExchangeRate(from: string): number {
    if (from === baseCurrency.value) return 1
    return Number(exchangeRates.value[from] || 1)
  }

  return {
    preferences,
    loadPreferences,
    updatePreference,
    setPreference: updatePreference, // alias for convenience
    resolvedTheme,
    currency,
    baseCurrency,
    enableBudgetAlerts,
    checkForUpdatesEnabled,
    exchangeRates,
    getExchangeRate,
    locale,
    dateFormat,
    theme,
    lastBackupDate,
    autoBackupPath,
    userName,
    menuStyle,
    isDark: computed(() => !!resolvedTheme.value)
  }
}

// Singleton-ish initialization
let initialized = false
export function initPreferences() {
  if (initialized) return
  const { loadPreferences } = usePreferences()
  loadPreferences()
  initialized = true
}
