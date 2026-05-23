<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, onMounted, watch, computed } from 'vue'
import { createTransactionsRepo } from './transactionsRepo'
import type { Transaction, CreateTransactionInput, UpdateTransactionInput } from './transactionsRepo'
import { createAccountsRepo } from '@/modules/accounts/accountsRepo'
import type { Account } from '@/modules/accounts/accountsRepo'
import TransactionList from './TransactionList.vue'
import TransactionForm from './TransactionForm.vue'
import TransferForm from './TransferForm.vue'
import ImportCsvModal from './ImportCsvModal.vue'
import ImportQifModal from './ImportQifModal.vue'
import ImportOfxModal from './ImportOfxModal.vue'
import ImportReviewModal from './ImportReviewModal.vue'
import type { TransferAccountsInput } from './transactionsRepo'
import { createInvestmentTransactionsRepo, type InvestmentTransaction } from '@/modules/wealth/investmentTransactionsRepo'
import { createSecuritiesRepo, type Security } from '@/modules/wealth/securitiesRepo'
import InvestmentTradeForm from '@/modules/wealth/InvestmentTradeForm.vue'
import {
  NLayout,
  NLayoutContent,
  NAlert,
  NButton,
  NModal,
  NSpace,
  NDropdown,
  NGrid,
  NGi,
  NCard,
  NStatistic,
  useMessage,
  useDialog
} from 'naive-ui'
import { useAccountRefresh } from '@/composables/useAccountRefresh'
import { usePreferences } from '@/composables/usePreferences'
import { useNavigation } from '@/composables/useNavigation'
import { useFormatting } from '@/services/formattingService'
import Big from 'big.js'
import AutomationRuleForm from '@/modules/automation/AutomationRuleForm.vue'
import { createAutomationRulesRepo } from '@/modules/automation/automationRulesRepo'
import { createCategoriesRepo, type Category } from '@/modules/categories/categoriesRepo'
import { applyRuleToExisting } from '@/services/rulesEngineService'
import { useSubscription } from '@/services/subscriptionService'
import { useTransactionFilters } from '@/composables/useTransactionFilters'
import { BudgetAlertService } from '@/services/BudgetAlertService'

const { t } = useI18n()
const txnRepo = createTransactionsRepo()
const accountRepo = createAccountsRepo()
const rulesRepo = createAutomationRulesRepo()
const categoryRepo = createCategoriesRepo()
const investRepo = createInvestmentTransactionsRepo()
const securityRepo = createSecuritiesRepo()
const message = useMessage()
const dialog = useDialog()
const { accountRefreshVersion, triggerAccountRefresh } = useAccountRefresh()
const { preselectedAccountId, triggerCsvImport, triggerTransactionForm, triggerTransferForm, searchQuery, setActiveTab } = useNavigation()
const { isFree } = useSubscription()
const { formatCurrency } = useFormatting()
const { isDark } = usePreferences()

const stats = computed(() => {
  let income = new Big(0)
  let expense = new Big(0)
  let transferIn = new Big(0)
  let transferOut = new Big(0)
  let uncategorised = 0

  transactions.value.forEach(t => {
    const amt = new Big(t.amount || 0)
    if (t.type === 'income') {
      income = income.plus(amt)
    } else if (t.type === 'expense') {
      expense = expense.plus(amt.abs())
    } else if (t.type === 'transfer') {
      if (amt.gt(0)) {
        transferIn = transferIn.plus(amt)
      } else {
        transferOut = transferOut.plus(amt.abs())
      }
    }

    if (!t.category_id && !(t as any).is_investment && t.type !== 'transfer') {
      uncategorised++
    }
  })

  return {
    count: transactions.value.length,
    income: income.toFixed(2),
    expense: expense.toFixed(2),
    transferIn: transferIn.toFixed(2),
    transferOut: transferOut.toFixed(2),
    uncategorised
  }
})

// --- State Definitions (Define BEFORE watchers) ---
const transactions = ref<Transaction[]>([])
const accounts = ref<Account[]>([])
const categories = ref<Category[]>([])
const securities = ref<Security[]>([])
const editingTxn = ref<Transaction | null>(null)
const editingInvestment = ref<InvestmentTransaction | null>(null)
const error = ref<string | null>(null)

const showTransactionModal = ref(false)
const showInvestmentModal = ref(false)
const showTransferModal = ref(false)
const showImportModal = ref(false)
const showImportQifModal = ref(false)
const showImportOfxModal = ref(false)
const showReviewModal = ref(false)
const reviewBatchId = ref<string | null>(null)
const showRuleModal = ref(false)
const rulePrefillData = ref<any>(null)

// Active filters (shared/persistent)
const { activeFilters } = useTransactionFilters()

// --- Watchers ---
watch(triggerCsvImport, (val) => {
  if (val) {
    showImportModal.value = true
    triggerCsvImport.value = false // Reset
  }
}, { immediate: true })

watch(triggerTransactionForm, (val) => {
  if (val) {
    handleAdd()
    triggerTransactionForm.value = false
  }
}, { immediate: true })

watch(triggerTransferForm, (val) => {
  if (val) {
    showTransferModal.value = true
    triggerTransferForm.value = false
  }
}, { immediate: true })

watch(accountRefreshVersion, async () => {
  await loadAccounts()
  await loadTransactions()
})

watch(preselectedAccountId, async (newVal) => {
  if (newVal) {
    activeFilters.value.account_id = newVal
    preselectedAccountId.value = null
    await loadTransactions()
  }
}, { immediate: true })

watch(searchQuery, async (newVal) => {
  if (newVal) {
    activeFilters.value.search_query = newVal
    searchQuery.value = '' // Clear global ref after consuming
    await loadTransactions()
  }
}, { immediate: true })

async function loadAccounts() {
  accounts.value = await accountRepo.list(false)
}

function mapInvestmentToStandard(it: InvestmentTransaction): any {
  const security = securities.value.find((s: Security) => s.id === it.security_id)
  const symbol = security?.symbol || ''

  let description = ''
  if (it.type === 'buy' || it.type === 'sell') {
    const action = it.type === 'buy' ? t('transactions.investment.buy') : t('transactions.investment.sell')
    description = `${action} ${it.units} ${symbol} @ $${parseFloat(it.price || '0').toFixed(2)}`
  } else if (it.type === 'deposit') {
    description = t('transactions.investment.deposit')
  } else if (it.type === 'withdraw') {
    description = t('transactions.investment.withdrawal')
  }

  return {
    ...it,
    description: description,
    merchant_name: symbol || 'Investment',
    type: (it.type === 'buy' || it.type === 'withdraw') ? 'expense' : 'income',
    status: 'posted',
    category_id: null,
    tags: ['Investment', it.type.toUpperCase()],
    is_investment: true,
    original_txn: it
  }
}

async function loadTransactions() {
  try {
    const filters: any = { limit: 50000 }
    if (activeFilters.value.account_id) filters.account_id = activeFilters.value.account_id
    if (activeFilters.value.category_id && activeFilters.value.category_id !== 'uncategorised')
      filters.category_id = activeFilters.value.category_id
    if (activeFilters.value.search_query) filters.search_query = activeFilters.value.search_query

    if (activeFilters.value.from_date)
      filters.from_date = new Date(activeFilters.value.from_date).toISOString().split('T')[0]
    if (activeFilters.value.to_date)
      filters.to_date = new Date(activeFilters.value.to_date).toISOString().split('T')[0]

    // Fetch standard transactions
    let standardList = await txnRepo.list(filters)
    if (activeFilters.value.category_id === 'uncategorised') {
      standardList = standardList.filter(t => t.category_id === null && t.type !== 'transfer')
    }

    // Fetch investment transactions
    // If a category is selected (other than empty), investment txns won't match as they have no category_id in DB
    let combinedList: any[] = [...standardList]

    if (!activeFilters.value.category_id || activeFilters.value.category_id === 'uncategorised') {
      // Only fetch investments if filtering for 'All Categories' or 'Uncategorised'
      const invFilters: any = {}
      if (activeFilters.value.account_id) invFilters.account_id = activeFilters.value.account_id

      const invList = await investRepo.list(invFilters)

      // Filter by date range manually if needed (repo doesn't support yet)
      let filteredInv = invList
      if (filters.from_date) filteredInv = filteredInv.filter(it => it.occurred_on >= filters.from_date)
      if (filters.to_date) filteredInv = filteredInv.filter(it => it.occurred_on <= filters.to_date)

      // Filter by search query manually if needed
      if (filters.search_query) {
        const q = filters.search_query.toLowerCase()
        filteredInv = filteredInv.filter(it =>
          (it.notes?.toLowerCase().includes(q)) ||
          securities.value.find((s: Security) => s.id === it.security_id)?.symbol.toLowerCase().includes(q)
        )
      }

      combinedList = [...combinedList, ...filteredInv.map(mapInvestmentToStandard)]
    }

    // Sort combined list by date desc, then created_at desc
    combinedList.sort((a, b) => {
      const dateDiff = (b.occurred_on || '').localeCompare(a.occurred_on || '')
      if (dateDiff !== 0) return dateDiff
      // Fallback to created_at (newest first)
      return (b.created_at || '').localeCompare(a.created_at || '')
    })

    transactions.value = combinedList
    error.value = null
  } catch (e) {
    error.value = String(e)
  }
}

onMounted(async () => {
  await loadAccounts()
  securities.value = await securityRepo.list()
  await loadTransactions()
  categories.value = await categoryRepo.list()
})

async function handleSubmit(data: CreateTransactionInput | UpdateTransactionInput) {
  try {
    const targetAccountId = (data as any).target_account_id
    if (editingTxn.value) {
      if (data.type === 'transfer' && targetAccountId) {
        await txnRepo.convertToTransfer(editingTxn.value.id, targetAccountId)
      } else {
        await txnRepo.update(editingTxn.value.id, data as UpdateTransactionInput)
      }
      editingTxn.value = null
    } else {
      if (data.type === 'transfer' && targetAccountId) {
        await txnRepo.transferBetweenAccounts({
          source_account_id: data.account_id,
          destination_account_id: targetAccountId,
          amount: data.amount,
          occurred_on: data.occurred_on,
          description: data.description,
          notes: data.notes,
        })
      } else {
        await txnRepo.create(data as CreateTransactionInput)
      }
    }
    showTransactionModal.value = false
    await loadTransactions()
    triggerAccountRefresh()
    BudgetAlertService.checkBudgets().catch(() => {})
    error.value = null
  } catch (e) {
    error.value = String(e)
  }
}

async function handleDelete(txn: any) {
  try {
    if (txn.is_investment) {
      await investRepo.remove(txn.id)
    } else {
      await txnRepo.remove(txn.id)
    }
    await loadTransactions()
    triggerAccountRefresh()
  } catch (e) {
    error.value = String(e)
  }
}

async function handleTransferSubmit(data: TransferAccountsInput) {
  try {
    await txnRepo.transferBetweenAccounts(data)
    await loadTransactions()
    triggerAccountRefresh()
    BudgetAlertService.checkBudgets().catch(() => {})
    showTransferModal.value = false
    error.value = null
  } catch (e: any) {
    error.value = e.message || String(e)
  }
}

async function handleImportSuccess(batchId: string) {
  await loadAccounts()
  await loadTransactions()
  triggerAccountRefresh()
  message.success(t('settings.demo_success')) // Using a generic success or should I add a specific one?
  if (batchId) {
    reviewBatchId.value = batchId
    showReviewModal.value = true
  }
}

function handleReviewResolve(txn: Transaction) {
  editingTxn.value = txn
  showTransactionModal.value = true
}

const importOptions = computed(() => [
  { label: t('common.import_csv'), key: 'csv' },
  { label: t('common.import_qif'), key: 'qif' },
  { label: t('common.import_ofx'), key: 'ofx' }
])

function handleImportSelect(key: string) {
  if (key === 'csv') showImportModal.value = true
  if (key === 'qif') showImportQifModal.value = true
  if (key === 'ofx') showImportOfxModal.value = true
}

function handleEdit(txn: any) {
  if (txn.is_investment) {
    editingInvestment.value = txn.original_txn
    showInvestmentModal.value = true
  } else {
    editingTxn.value = txn
    showTransactionModal.value = true
  }
}

function handleAdd() {
  editingTxn.value = null
  showTransactionModal.value = true
}

function handleCancelEdit() {
  showTransactionModal.value = false
  editingTxn.value = null
  editingInvestment.value = null
  showInvestmentModal.value = false
}

function handleJumpTo(txn: Transaction) {
  activeFilters.value.account_id = txn.account_id
  editingTxn.value = txn
}

async function handleInvestmentSubmit() {
  showInvestmentModal.value = false
  editingInvestment.value = null
  triggerAccountRefresh()
  await loadTransactions()
}

async function handleBulkUpdateCategory(ids: string[], categoryId: string | null) {
  try {
    await txnRepo.bulkUpdateCategory(ids, categoryId)
    triggerAccountRefresh()
  } catch (e) {
    error.value = String(e)
  }
}

async function handleFilter(f: {
  account_id: string
  category_id: string
  search_query: string
  from_date: number | null
  to_date: number | null
}) {
  activeFilters.value = f
  await loadTransactions()
}

async function handleCreateRule(txn: Transaction) {
  if (isFree.value) {
    const currentRules = await rulesRepo.list()
    if (currentRules.length >= 20) {
      dialog.warning({
        title: t('transactions.rules.limit_reached_title'),
        content: t('transactions.rules.limit_reached_desc'),
        positiveText: t('transactions.rules.i_understand'),
        negativeText: t('transactions.rules.upgrade_pro'),
        onNegativeClick: () => {
          setActiveTab('settings', 'subscription')
        }
      })
      return
    }
  }

  rulePrefillData.value = {
    name: `Rule for ${txn.description || txn.merchant_name || 'Transaction'}`,
    priority: 0,
    conditions: [
      {
        field: txn.description ? 'description' : 'merchant_name',
        type: 'contains',
        value: txn.description || txn.merchant_name || ''
      }
    ],
    action_category_id: txn.category_id,
    action_merchant_name: txn.merchant_name || '',
    apply_to_existing: false
  }
  showRuleModal.value = true
}

async function handleRuleSubmit(data: any) {
  try {
    const savedRule = await rulesRepo.create(data)
    message.success(t('transactions.rules.success_msg'))
    showRuleModal.value = false

    if (savedRule) {
      const ruleRef = savedRule
      setTimeout(() => {
        dialog.success({
          title: t('transactions.rules.apply_existing_title'),
          content: t('transactions.rules.apply_existing_desc'),
          positiveText: t('transactions.rules.yes_apply'),
          negativeText: t('transactions.rules.later'),
          onPositiveClick: () => {
            handleApplyExisting(ruleRef)
          }
        })
      }, 300)
    }
  } catch (e: any) {
    message.error(`${t('settings.pref_failed')}: ${e.message}`)
  }
}

async function handleApplyExisting(rule: any) {
  try {
    const updatedCount = await applyRuleToExisting(rule)
    message.success(t('transactions.rules.apply_success', { count: updatedCount }))
    await loadTransactions()
    triggerAccountRefresh()
  } catch (e: any) {
    message.error(`${t('settings.pref_failed')}: ${e.message}`)
  }
}
</script>

<template>
  <div class="transactions-page">
    <div class="page-header">
      <span class="page-title">{{ $t('transactions.title') }}</span>
      <NSpace>
        <NButton type="primary" size="small" @click="handleAdd">
          📝 {{ $t('transactions.add_transaction') }}
        </NButton>
        <NDropdown trigger="click" :options="importOptions" @select="handleImportSelect">
          <NButton type="default" size="small">
            {{ $t('header.import_data') }}
          </NButton>
        </NDropdown>
        <NButton type="default" size="small" @click="showTransferModal = true">
          {{ $t('transactions.transfer_funds') }}
        </NButton>
      </NSpace>
    </div>

    <div class="stats-row">
      <NGrid :cols="6" :x-gap="12">
        <NGi>
          <NCard size="small" class="stat-card">
            <NStatistic :label="$t('transactions.stats.total_count')" :value="stats.count">
              <template #prefix>📦</template>
            </NStatistic>
          </NCard>
        </NGi>
        <NGi>
          <NCard size="small" class="stat-card">
            <NStatistic :label="$t('transactions.stats.uncategorised')" :value="stats.uncategorised">
              <template #prefix>🏷️</template>
            </NStatistic>
          </NCard>
        </NGi>
        <NGi>
          <NCard size="small" class="stat-card">
            <NStatistic :label="$t('transactions.stats.income')" :value="formatCurrency(stats.income)">
              <template #prefix>
                <span style="color: #18a058; font-weight: bold; margin-right: 4px">↑</span>
              </template>
            </NStatistic>
          </NCard>
        </NGi>
        <NGi>
          <NCard size="small" class="stat-card">
            <NStatistic :label="$t('transactions.stats.expense')" :value="formatCurrency(stats.expense)">
              <template #prefix>
                <span style="color: #d03050; font-weight: bold; margin-right: 4px">↓</span>
              </template>
            </NStatistic>
          </NCard>
        </NGi>
        <NGi>
          <NCard size="small" class="stat-card">
            <NStatistic :label="$t('transactions.stats.transfer_in')" :value="formatCurrency(stats.transferIn)">
              <template #prefix>
                <span style="color: #18a058; font-weight: bold; opacity: 0.6; margin-right: 4px">📥</span>
              </template>
            </NStatistic>
          </NCard>
        </NGi>
        <NGi>
          <NCard size="small" class="stat-card">
            <NStatistic :label="$t('transactions.stats.transfer_out')" :value="formatCurrency(stats.transferOut)">
              <template #prefix>
                <span style="color: #d03050; font-weight: bold; opacity: 0.6; margin-right: 4px">📤</span>
              </template>
            </NStatistic>
          </NCard>
        </NGi>
      </NGrid>
    </div>

    <NAlert v-if="error" type="error" style="margin: 12px 16px" :title="error" :show-icon="true" />

    <NLayout style="flex: 1; overflow: hidden; background: transparent">
      <NLayoutContent style="overflow-y: auto; padding: 0; background: transparent">
        <TransactionList
:transactions="transactions" :accounts="accounts" :filter-values="activeFilters"
          @edit="handleEdit" @delete="handleDelete" @filter="handleFilter"
          @bulk-update-category="handleBulkUpdateCategory" @create-rule="handleCreateRule" />
      </NLayoutContent>
    </NLayout>

    <NModal
v-model:show="showTransactionModal" preset="card"
      :title="editingTxn ? $t('transactions.edit_transaction') : $t('transactions.new_transaction')" style="width: 800px; max-width: 95vw">
      <TransactionForm
:editing-transaction="editingTxn" :accounts="accounts" @submit="handleSubmit"
        @cancel="handleCancelEdit" @jump-to="handleJumpTo" />
    </NModal>

    <NModal v-model:show="showTransferModal" preset="card" :title="$t('transactions.transfer_funds')" style="width: 500px; max-width: 90vw">
      <TransferForm :accounts="accounts" @submit="handleTransferSubmit" @cancel="showTransferModal = false" />
    </NModal>

    <ImportCsvModal v-model:show="showImportModal" :accounts="accounts" @success="handleImportSuccess" />

    <ImportQifModal v-model:show="showImportQifModal" :accounts="accounts" @success="handleImportSuccess" />

    <ImportOfxModal v-model:show="showImportOfxModal" :accounts="accounts" @success="handleImportSuccess" />

    <ImportReviewModal
      v-model:show="showReviewModal"
      :batch-id="reviewBatchId"
      @resolve="handleReviewResolve"
    />

    <NModal
v-model:show="showRuleModal" preset="card" :title="$t('transactions.create_rule')"
      style="width: 650px; max-width: 95vw">
      <AutomationRuleForm
:editing-rule="null" :prefill-data="rulePrefillData" :categories="categories"
        @submit="handleRuleSubmit" @cancel="showRuleModal = false" />
    </NModal>

    <NModal v-model:show="showInvestmentModal" preset="card" :title="$t('transactions.edit_investment')" style="width: 600px">
      <InvestmentTradeForm
v-if="editingInvestment" :transaction="editingInvestment" :accounts="accounts"
        :securities="securities" @success="handleInvestmentSubmit" @cancel="handleCancelEdit" />
    </NModal>
  </div>
</template>

<style scoped>
.transactions-page {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.page-header {
  padding: 12px 16px;
  border-bottom: 1px solid #efeff5;
  flex-shrink: 0;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.page-title {
  font-size: 20px;
  font-weight: 700;
}

.stats-row {
  padding: 16px;
  background-color: v-bind("isDark ? 'transparent' : '#fcfcfd'");
  border-bottom: 1px solid #efeff5;
}

.stat-card {
  border-radius: 12px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.02);
  transition: transform 0.2s ease;
}

.stat-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.05);
}
</style>
