<script setup lang="ts">
import { ref, onMounted, onUnmounted, watch } from 'vue'
import {
  NModal,
  NInput,
  NList,
  NListItem,
  NThing,
  NIcon,
  NSpace,
  NTag,
  NText,
  NScrollbar,
  NEmpty
} from 'naive-ui'
import {
  SearchOutline,
  WalletOutline,
  SwapHorizontalOutline,
  GridOutline,
  TrendingUpOutline,
  ChevronForwardOutline
} from '@vicons/ionicons5'
import { useSearchService, type SearchResults } from '@/services/searchService'
import { useNavigation } from '@/composables/useNavigation'
import { useFormatting } from '@/services/formattingService'
import { usePreferences } from '@/composables/usePreferences'

const props = defineProps<{
  show: boolean
}>()

const emit = defineEmits<{
  'update:show': [boolean]
}>()

const showSearch = ref(false)
const query = ref('')
const results = ref<SearchResults>({ accounts: [], transactions: [], categories: [], securities: [] })
const isLoading = ref(false)
const { search } = useSearchService()
const { setActiveTab, searchQuery: globalSearchQuery } = useNavigation()
const { formatCurrency, formatDate } = useFormatting()
const { isDark } = usePreferences()

const isMac = typeof navigator !== 'undefined' && navigator.platform.indexOf('Mac') !== -1
const metaKeyLabel = isMac ? '⌘' : 'Ctrl'

watch(() => props.show, (val) => {
  showSearch.value = val
  if (val) {
    setTimeout(() => {
      document.getElementById('global-search-input')?.focus()
    }, 100)
  }
})

watch(showSearch, (val) => {
  emit('update:show', val)
})

let debounceTimer: any = null
watch(query, (val) => {
  if (debounceTimer) clearTimeout(debounceTimer)
  debounceTimer = setTimeout(async () => {
    isLoading.value = true
    results.value = await search(val)
    isLoading.value = false
  }, 300)
})

function handleSearch(val: string) {
  query.value = val
}

function close() {
  showSearch.value = false
  query.value = ''
}

function handleAccountClick() {
  setActiveTab('accounts')
  // For now we just go to accounts list, later we can add "go to detail"
  close()
}

function handleTransactionClick(t: any) {
  globalSearchQuery.value = t.merchant_name || t.description || ''
  setActiveTab('transactions')
  close()
}

function handleCategoryClick() {
  setActiveTab('settings')
  close()
}

function handleSecurityClick() {
  setActiveTab('wealth')
  close()
}

// Global shortcut
onMounted(() => {
  const handleKeydown = (e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault()
      showSearch.value = true
    }
  }
  window.addEventListener('keydown', handleKeydown)
  onUnmounted(() => window.removeEventListener('keydown', handleKeydown))
})
</script>

<template>
  <NModal v-model:show="showSearch" :mask-closable="true" transform-origin="center">
    <div class="search-modal-content" :class="{ 'dark': isDark }">
      <div class="search-input-wrapper">
        <NInput
          id="global-search-input"
          v-model:value="query"
          placeholder="Search everything (transactions, accounts, securities...)"
          size="large"
          round
          clearable
          @update:value="handleSearch"
        >
          <template #prefix>
            <NIcon><SearchOutline /></NIcon>
          </template>
          <template #suffix>
            <NText v-if="!query" depth="3" class="search-shortcut-hint">
              <kbd>{{ metaKeyLabel }} K</kbd>
            </NText>
          </template>
        </NInput>
      </div>

      <NScrollbar style="max-height: 70vh">
        <div class="results-container">
          <NEmpty
v-if="query.length >= 2 && !isLoading && 
            !results.accounts.length && !results.transactions.length && 
            !results.categories.length && !results.securities.length" 
            description="No results found" 
            style="padding: 40px 0"
          />
          
          <div v-if="query.length < 2" class="search-hint">
            <NText depth="3">Type at least 2 characters to search...</NText>
          </div>

          <!-- Accounts -->
          <div v-if="results.accounts.length" class="category-section">
            <div class="category-header">
              <NIcon><WalletOutline /></NIcon>
              <span>Accounts</span>
            </div>
            <NList hoverable clickable>
              <NListItem v-for="h in results.accounts" :key="h.id" @click="handleAccountClick">
                <NThing :title="h.name" :description="h.institution_name || 'Manual Account'" />
                <template #suffix>
                  <NIcon><ChevronForwardOutline /></NIcon>
                </template>
              </NListItem>
            </NList>
          </div>

          <!-- Transactions -->
          <div v-if="results.transactions.length" class="category-section">
            <div class="category-header">
              <NIcon><SwapHorizontalOutline /></NIcon>
              <span>Transactions</span>
            </div>
            <NList hoverable clickable>
              <NListItem v-for="t in results.transactions" :key="t.id" @click="handleTransactionClick(t)">
                <NThing :title="t.merchant_name || t.description || 'Transaction'">
                  <template #description>
                    <NSpace size="small" align="center">
                      <NText depth="3" style="font-size: 12px">{{ formatDate(t.occurred_on) }}</NText>
                      <NTag :type="t.type === 'income' ? 'success' : 'error'" size="small" round :bordered="false">
                        {{ formatCurrency(t.amount, t.currency_code) }}
                      </NTag>
                    </NSpace>
                  </template>
                </NThing>
                <template #suffix>
                  <NIcon><ChevronForwardOutline /></NIcon>
                </template>
              </NListItem>
            </NList>
          </div>

          <!-- Securities -->
          <div v-if="results.securities.length" class="category-section">
            <div class="category-header">
              <NIcon><TrendingUpOutline /></NIcon>
              <span>Securities</span>
            </div>
            <NList hoverable clickable>
              <NListItem v-for="s in results.securities" :key="s.id" @click="handleSecurityClick">
                <NThing :title="s.symbol" :description="s.name" />
                <template #suffix>
                  <NIcon><ChevronForwardOutline /></NIcon>
                </template>
              </NListItem>
            </NList>
          </div>

          <!-- Categories -->
          <div v-if="results.categories.length" class="category-section">
            <div class="category-header">
              <NIcon><GridOutline /></NIcon>
              <span>Categories</span>
            </div>
            <NList hoverable clickable>
              <NListItem v-for="c in results.categories" :key="c.id" @click="handleCategoryClick">
                <NThing :title="c.name" />
                <template #suffix>
                  <NIcon><ChevronForwardOutline /></NIcon>
                </template>
              </NListItem>
            </NList>
          </div>
        </div>
      </NScrollbar>
      
      <div class="search-footer">
        <NText depth="3">
          <kbd>Esc</kbd> to close &bull; <kbd>Enter</kbd> to view details
        </NText>
      </div>
    </div>
  </NModal>
</template>

<style scoped>
.search-modal-content {
  background: white;
  width: 650px;
  max-width: 95vw;
  border-radius: 12px;
  overflow: hidden;
  box-shadow: 0 10px 40px rgba(0,0,0,0.15);
}

.search-modal-content.dark {
  background: #2c2c32;
}

.search-input-wrapper {
  padding: 16px;
  border-bottom: 1px solid #efeff5;
}

.dark .search-input-wrapper {
  border-bottom-color: #3d3d45;
}

.results-container {
  padding: 8px 16px 24px 16px;
}

.category-section {
  margin-top: 16px;
}

.category-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 4px 0 8px 0;
  font-size: 11px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: #9ca3af;
}

.search-hint {
  padding: 60px 0;
  text-align: center;
}

.search-footer {
  padding: 12px 16px;
  background: #fafafc;
  border-top: 1px solid #efeff5;
  font-size: 12px;
}

.dark .search-footer {
  background: #24242a;
  border-top-color: #3d3d45;
}

.search-shortcut-hint {
  display: flex;
  align-items: center;
  padding-right: 4px;
}

kbd {
  background: #eee;
  padding: 2px 6px;
  border-radius: 4px;
  font-family: inherit;
  font-weight: 600;
  font-size: 10px;
  border: 1px solid #ddd;
}

.dark kbd {
  background: #444;
  color: #ccc;
  border-color: #555;
}

:deep(.n-list-item) {
  border-radius: 8px;
  margin: 2px 0;
  padding: 10px 12px !important;
}

:deep(.n-list-item:hover) {
  background-color: rgba(99, 102, 241, 0.05);
}

.dark :deep(.n-list-item:hover) {
  background-color: rgba(99, 102, 241, 0.1);
}
</style>
