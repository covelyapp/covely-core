/**
 * Lightweight cross-component signal — increment `version` to tell
 * AccountsPage that it should re-fetch account balances.
 *
 * Usage:
 *   - TransactionsPage calls `triggerAccountRefresh()` after any mutation.
 *   - AccountsPage watches `accountRefreshVersion` and reloads on change.
 */
import { ref } from 'vue'

const accountRefreshVersion = ref(0)

export function useAccountRefresh() {
  function triggerAccountRefresh() {
    accountRefreshVersion.value++
  }

  return { accountRefreshVersion, triggerAccountRefresh }
}
