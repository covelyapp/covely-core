import { ref, computed } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import { usePreferences } from '@/composables/usePreferences'
import { useDb } from '@/composables/useDb'

const isLocked = ref(true)
const lastActivity = ref(Date.now())

export function useAuth() {
  const { preferences, setPreference } = usePreferences()
  const db = useDb()

  const hasPinSet = computed(() => !!preferences.value.auth_pin_hash)
  const timeoutMs = computed(() => parseInt(preferences.value.auth_timeout_ms || '300000'))

  async function hashPin(pin: string): Promise<string> {
    const encoder = new TextEncoder()
    const data = encoder.encode(pin)
    const hashBuffer = await crypto.subtle.digest('SHA-256', data)
    const hashArray = Array.from(new Uint8Array(hashBuffer))
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
  }

  async function unlock(pin: string): Promise<boolean> {
    const hashed = await hashPin(pin)
    if (hashed === preferences.value.auth_pin_hash) {
      isLocked.value = false
      refreshActivity()
      return true
    }
    return false
  }

  async function setPin(pin: string) {
    const hashed = await hashPin(pin)
    await setPreference('auth_pin_hash', hashed)
    isLocked.value = false
    refreshActivity()
  }

  function lock() {
    isLocked.value = true
  }

  function refreshActivity() {
    lastActivity.value = Date.now()
  }

  function checkTimeout() {
    if (!hasPinSet.value || isLocked.value) return
    const now = Date.now()
    if (now - lastActivity.value > timeoutMs.value) {
      lock()
    }
  }

  async function resetVault() {
    const tables = [
      'transactions',
      'transaction_tags',
      'accounts',
      'import_batches',
      'budgets',
      'investment_transactions',
      'security_prices',
      'category_rules',
      'preferences'
    ]

    for (const table of tables) {
      try {
        await db.execute(`DELETE FROM ${table}`)
      } catch (e) {
        console.error(`Failed to wipe table ${table}:`, e)
      }
    }

    // Force reload to restart onboarding
    window.location.reload()
  }

  async function checkBiometryAvailable(): Promise<boolean> {
    try {
      return await invoke('check_biometry_status')
    } catch (e) {
      console.error('Biometry check failed:', e)
      return false
    }
  }

  async function authenticateBiometric(): Promise<boolean> {
    try {
      const success = await invoke<boolean>('authenticate_biometry', { 
        reason: 'Unlock Covely Vault' 
      })
      if (success) {
        isLocked.value = false
        refreshActivity()
        
        // Removed: We no longer force-enable 'auth_biometric_enabled' here.
        // The setting should only be toggled explicitly in the Preferences menu.
        
        return true
      }
      return false
    } catch (e) {
      console.error('Biometry authentication failed:', e)
      return false
    }
  }

  return {
    isLocked,
    hasPinSet,
    unlock,
    setPin,
    lock,
    refreshActivity,
    checkTimeout,
    resetVault,
    checkBiometryAvailable,
    authenticateBiometric
  }
}
