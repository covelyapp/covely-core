import { ref, watch } from 'vue'

export interface TransactionFilters {
  account_id: string
  category_id: string
  search_query: string
  from_date: number | null
  to_date: number | null
}

const STORAGE_KEY = 'finance_transaction_filters_v1'

const defaultFilters: TransactionFilters = {
  account_id: '',
  category_id: '',
  search_query: '',
  from_date: null,
  to_date: null
}

function loadSavedFilters(): TransactionFilters {
  const saved = localStorage.getItem(STORAGE_KEY)
  if (saved) {
    try {
      return { ...defaultFilters, ...JSON.parse(saved) }
    } catch (e) {
      console.error('Failed to parse saved filters', e)
    }
  }
  return { ...defaultFilters }
}

// These are outside the function so they are shared (singleton) across the app session
const activeFilters = ref<TransactionFilters>(loadSavedFilters())

// Auto-persist changes to localStorage
watch(activeFilters, (newVal) => {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(newVal))
}, { deep: true })

export function useTransactionFilters() {
  function setFilters(newFilters: Partial<TransactionFilters>) {
    activeFilters.value = { ...activeFilters.value, ...newFilters }
  }

  function resetFilters() {
    activeFilters.value = { ...defaultFilters }
  }

  return {
    activeFilters,
    setFilters,
    resetFilters
  }
}
