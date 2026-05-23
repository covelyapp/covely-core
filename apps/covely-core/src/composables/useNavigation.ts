import { ref, computed } from 'vue'

const activeTab = ref('dashboard')
const sidebarContext = ref('dashboard')
const settingsTab = ref('preferences')
const reportsTab = ref('spending')
const wealthTab = ref('portfolio')
const recurringTab = ref('active')
const preselectedAccountId = ref<string | null>(null)
const triggerCsvImport = ref(false)
const triggerWealthSetup = ref(false)
const triggerAssetForm = ref(false)
const triggerPriceSync = ref(false)
const triggerAccountForm = ref(false)
const triggerTransactionForm = ref(false)
const triggerTransferForm = ref(false)
const triggerGlobalSearch = ref(false)
const isSidebarCollapsed = ref(false)
const searchQuery = ref('')

export function useNavigation() {
  const breadcrumbs = computed(() => {
    const map: Record<string, string[]> = {
      dashboard: ['Home', 'Dashboard'],
      accounts: ['Home', 'Accounts'],
      transactions: ['Transactions', 'All'],
      reports: ['Reports', 'Spending'],
      budget: ['Budget', 'Overview'],
      wealth: ['Wealth', 'Portfolio'],
      recurring: ['Home', 'Recurring'],
      settings: ['Settings', 'Preferences'],
      help: ['Home', 'Help']
    }
    return map[activeTab.value] || ['Home']
  })

  function navigateToTransactions(accountId: string) {
    preselectedAccountId.value = accountId
    activeTab.value = 'transactions'
    sidebarContext.value = 'banking'
  }

  function setActiveTab(tab: string, subTab?: string) {
    activeTab.value = tab
    if (tab === 'settings' && subTab) {
      settingsTab.value = subTab
    } else if (tab === 'reports' && subTab) {
      reportsTab.value = subTab
    } else if (tab === 'wealth' && subTab) {
      wealthTab.value = subTab
    } else if (tab === 'recurring' && subTab) {
      recurringTab.value = subTab
    }

    if (tab !== 'settings' && tab !== 'help') {
      if (tab === 'reports' && sidebarContext.value === 'budget') {
        // Do nothing, let sidebarContext stay as 'budget'
      } else if (tab === 'accounts' || tab === 'transactions') {
        sidebarContext.value = 'banking'
      } else {
        sidebarContext.value = tab
      }
    } else {
      if (sidebarContext.value === 'dashboard') {
        sidebarContext.value = 'settings'
      }
    }
  }

  return {
    activeTab,
    sidebarContext,
    settingsTab,
    reportsTab,
    wealthTab,
    recurringTab,
    preselectedAccountId,
    triggerCsvImport,
    triggerWealthSetup,
    triggerAssetForm,
    triggerPriceSync,
    triggerAccountForm,
    triggerTransactionForm,
    triggerTransferForm,
    triggerGlobalSearch,
    isSidebarCollapsed,
    searchQuery,
    breadcrumbs,
    navigateToTransactions,
    setActiveTab
  }
}
