<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { createTransactionsRepo, type Transaction } from './transactionsRepo'
import type { Account } from '@/modules/accounts/accountsRepo'
import {
  NDataTable,
  NButton,
  NSpace,
  NTag,
  NH3,
  NSelect,
  NDatePicker,
  NInput,
  NDropdown,
  useDialog,
  useMessage,
  type DataTableColumns,
  type TagProps,
  type SelectOption,
} from 'naive-ui'
import { h, computed, ref, onMounted, watch } from 'vue'
import { createCategoriesRepo, type Category } from '@/modules/categories/categoriesRepo'
import { useAccountRefresh } from '@/composables/useAccountRefresh'
import { useFormatting } from '@/services/formattingService'
import Big from 'big.js'
import SplitTransactionModal from './SplitTransactionModal.vue'
import SplitDetailRow from './components/SplitDetailRow.vue'

const props = defineProps<{
  transactions: Transaction[]
  accounts: Account[]
  filterValues?: {
    account_id: string
    category_id: string
    search_query: string
    from_date: number | null
    to_date: number | null
  }
}>()

const emit = defineEmits<{
  edit: [txn: Transaction]
  delete: [txn: Transaction]
  createRule: [txn: Transaction]
  filter: [filters: {
    account_id: string
    category_id: string
    search_query: string
    from_date: number | null
    to_date: number | null
  }]
  bulkUpdateCategory: [ids: string[], categoryId: string | null]
}>()

const { t } = useI18n()
// ── Filter state ───────────────────────────────────────────────────────────
const filterAccountId = ref('')
const filterCategoryId = ref('')
const filterSearchQuery = ref('')
const filterDateRange = ref<[number, number] | null>(null)

// ── Split Modal State ──────────────────────────────────────────────────────
const showSplitModal = ref(false)
const selectedTransactionForSplit = ref<Transaction | null>(null)

watch(() => props.filterValues, (newFilters) => {
  if (newFilters) {
    if (newFilters.account_id !== undefined) filterAccountId.value = newFilters.account_id
    if (newFilters.category_id !== undefined) filterCategoryId.value = newFilters.category_id
    if (newFilters.search_query !== undefined) filterSearchQuery.value = newFilters.search_query
    if (newFilters.from_date !== undefined && newFilters.to_date !== undefined) {
      if (newFilters.from_date && newFilters.to_date) {
        filterDateRange.value = [newFilters.from_date, newFilters.to_date]
      } else {
        filterDateRange.value = null
      }
    }
  }
}, { immediate: true, deep: true })

const categories = ref<Category[]>([])
const categoryOptions = computed<SelectOption[]>(() => {
  const options = [
    { label: t('transactions.filters.all_categories'), value: '' },
    { label: t('transactions.filters.uncategorised_only'), value: 'uncategorised' },
    ...categories.value.map((c) => {
      let label = c.name
      if (c.parent_id) {
        const parent = categories.value.find(p => p.id === c.parent_id)
        if (parent) label = `${parent.name} > ${c.name}`
      }
      return { label, value: c.id }
    }),
  ]

  if (filterCategoryId.value && filterCategoryId.value !== 'uncategorised' && !options.some(o => o.value === filterCategoryId.value)) {
    options.push({ label: t('transactions.filters.loading'), value: filterCategoryId.value })
  }

  return options
})

const accountOptions = computed<SelectOption[]>(() => {
  const options = [
    { label: t('transactions.filters.all_accounts'), value: '' },
    ...props.accounts.map((a) => ({ label: a.name, value: a.id })),
  ]

  if (filterAccountId.value && !options.some(o => o.value === filterAccountId.value)) {
    options.push({ label: t('transactions.filters.loading'), value: filterAccountId.value })
  }

  return options
})

const { accountRefreshVersion } = useAccountRefresh()

async function loadCategories() {
  const catRepo = createCategoriesRepo()
  categories.value = await catRepo.list()
}

onMounted(loadCategories)

watch(accountRefreshVersion, loadCategories)

let searchTimeout: ReturnType<typeof setTimeout> | null = null
function applyFilterDebounced() {
  if (searchTimeout) clearTimeout(searchTimeout)
  searchTimeout = setTimeout(applyFilter, 300)
}

function applyFilter() {
  emit('filter', {
    account_id: filterAccountId.value,
    category_id: filterCategoryId.value,
    search_query: filterSearchQuery.value,
    from_date: filterDateRange.value ? filterDateRange.value[0] : null,
    to_date: filterDateRange.value ? filterDateRange.value[1] : null,
  })
}

const dialog = useDialog()

function handleDelete(row: Transaction) {
  dialog.warning({
    title: t('transactions.actions.delete_confirm_title'),
    content: t('transactions.actions.delete_confirm_desc'),
    positiveText: t('common.delete'),
    negativeText: t('common.cancel'),
    onPositiveClick: () => emit('delete', row)
  })
}

function handleMenuSelect(key: string, row: Transaction) {
  if (key === 'split') {
    selectedTransactionForSplit.value = row
    showSplitModal.value = true
  }
  if (key === 'transfer') handleConvertToTransfer(row)
  if (key === 'rule') emit('createRule', row)
  if (key === 'delete') handleDelete(row)
}

const message = useMessage()
const { triggerAccountRefresh } = useAccountRefresh()
const { formatCurrency } = useFormatting()

async function handleConvertToTransfer(row: Transaction) {
  const selectedAccountId = ref<string | null>(null)

  dialog.info({
    title: t('transactions.actions.convert_transfer_title'),
    content: () => h('div', [
      h('p', t('transactions.actions.convert_transfer_desc', { amount: formatCurrency(row.amount, row.currency_code) })),
      h(NSelect, {
        options: accountOptions.value.filter(o => o.value !== '' && o.value !== row.account_id),
        placeholder: t('transactions.actions.select_account'),
        onUpdateValue: (v: string) => { selectedAccountId.value = v }
      })
    ]),
    positiveText: t('transactions.actions.convert'),
    negativeText: t('common.cancel'),
    onPositiveClick: async () => {
      if (!selectedAccountId.value) {
        message.warning(t('transactions.actions.select_account'))
        return false
      }
      try {
        const repo = createTransactionsRepo()
        await repo.convertToTransfer(row.id, selectedAccountId.value)
        message.success(t('transactions.actions.convert_success'))
        triggerAccountRefresh()
        emit('filter', {
          account_id: filterAccountId.value,
          category_id: filterCategoryId.value,
          search_query: filterSearchQuery.value,
          from_date: filterDateRange.value ? filterDateRange.value[0] : null,
          to_date: filterDateRange.value ? filterDateRange.value[1] : null,
        })
      } catch (e: any) {
        message.error(`${t('settings.pref_failed')}: ${e.message}`)
      }
    }
  })
}

const moreOptions = (row: Transaction) => {
  const options = [
    { label: t('transactions.actions.mark_transfer'), key: 'transfer' },
    { label: t('transactions.actions.create_rule'), key: 'rule' },
  ]
  
  // Only allow splitting expenses or income that are not already children or transfers
  if (!row.parent_id && ['expense', 'income'].includes(row.type)) {
    options.unshift({ label: t('transactions.actions.split'), key: 'split' })
  }

  options.push({ label: t('common.delete'), key: 'delete' })
  return options
}

// ── Bulk Actions ───────────────────────────────────────────────────────────
const checkedRowKeys = ref<string[]>([])
const bulkCategoryId = ref<string | null>(null)
const pageSize = ref(30)
const pageSizeOptions = computed(() => [
  { label: t('common.per_page', { count: 10 }), value: 10 },
  { label: t('common.per_page', { count: 20 }), value: 20 },
  { label: t('common.per_page', { count: 30 }), value: 30 },
  { label: t('common.per_page', { count: 50 }), value: 50 },
  { label: t('common.per_page', { count: 100 }), value: 100 },
])

function handleBulkApply() {
  if (checkedRowKeys.value.length === 0) return
  const targetCat = bulkCategoryId.value === 'null' ? null : bulkCategoryId.value
  emit('bulkUpdateCategory', checkedRowKeys.value, targetCat)
  checkedRowKeys.value = []
  bulkCategoryId.value = null
}

// ── Formatters ─────────────────────────────────────────────────────────────
// Removed formatAmount - using formatCurrency from useFormatting

const typeTagType: Record<Transaction['type'], TagProps['type']> = {
  expense: 'error',
  income: 'success',
  transfer: 'info',
  loan_payment: 'info',
  adjustment: 'warning',
}

const statusTagType: Record<Transaction['status'], TagProps['type']> = {
  posted: 'default',
  pending: 'warning',
  reconciled: 'success',
  void: 'error',
}

function accountName(id: string): string {
  return props.accounts.find((a) => a.id === id)?.name ?? '—'
}

function categoryName(id: string | null): string {
  if (id === 'cat-sys-split') return t('transactions.actions.split')
  if (!id) return t('transactions.filters.uncategorised_only').replace(' Only', '') 
  return categories.value.find((c) => c.id === id)?.name ?? t('transactions.types.unknown')
}

// ── Expansion ──────────────────────────────────────────────────────────────
const expandedRowKeys = ref<string[]>([])

// ── Columns ────────────────────────────────────────────────────────────────
const columns = computed<DataTableColumns<Transaction>>(() => [
  {
    type: 'expand',
    renderExpand: (row) => {
      if (row.category_id !== 'cat-sys-split') return null
      // We'll use a component to fetch and show splits asynchronously
      return h(SplitDetailRow, { transactionId: row.id })
    }
  },
  {
    type: 'selection',
  },
  {
    title: t('transactions.columns.date'),
    key: 'occurred_on',
    width: 100,
    sorter: (a, b) => {
      const d = a.occurred_on.localeCompare(b.occurred_on)
      if (d !== 0) return d
      return (a.created_at || '').localeCompare(b.created_at || '')
    },
    defaultSortOrder: 'descend',
  },
  {
    title: t('transactions.columns.account'),
    key: 'account_id',
    width: 140,
    render(row) {
      return accountName(row.account_id)
    },
  },
  {
    title: t('transactions.columns.description'),
    key: 'description',
    minWidth: 160,
    render(row) {
      const tagsEl = row.tags && row.tags.length > 0
        ? h('div', { class: 'tags-row' }, row.tags.map(t => h(NTag, { size: 'tiny', bordered: false, round: true }, { default: () => t })))
        : null

      return h('div', { class: 'cell-desc' }, [
        h('span', row.description ?? row.merchant_name ?? '—'),
        row.merchant_name && row.description
          ? h('span', { class: 'merchant-text' }, row.merchant_name)
          : null,
        tagsEl
      ])
    },
  },
  {
    title: t('transactions.columns.category'),
    key: 'category_id',
    width: 140,
    sorter: (a: any, b: any) => {
      const getSortName = (row: any) => {
        if (row.is_investment) return t('transactions.types.wealth')
        if (row.type === 'transfer') return '—'
        return categoryName(row.category_id)
      }
      return getSortName(a).localeCompare(getSortName(b))
    },
    render(row: any) {
      if (row.is_investment) {
        return h('span', { style: { color: '#18a058', fontWeight: '500' } }, t('transactions.types.wealth'))
      }
      if (row.type === 'transfer') {
        return h('span', { style: { color: '#909399', fontSize: '0.85rem' } }, '—')
      }
      if (row.category_id === 'cat-sys-split') {
        return h(NSpace, { size: 4, align: 'center' }, {
          default: () => [
            h(NTag, { size: 'tiny', type: 'info', bordered: false, round: true }, { default: () => t('transactions.actions.split') }),
            h('span', { style: { color: '#8c8fa8', fontSize: '0.85rem' } }, t('transactions.actions.split'))
          ]
        })
      }
      if (!row.category_id) {
        return h('span', { style: { color: '#909399', fontSize: '0.85rem' } }, t('transactions.filters.uncategorised_only').replace(' Only', ''))
      }
      return h('span', categoryName(row.category_id))
    },
  },
  {
    title: t('transactions.columns.type'),
    key: 'type',
    width: 110,
    sorter: (a: any, b: any) => {
      const getTypeName = (row: any) => {
        if (row.is_investment) return (row.original_txn?.type || t('transactions.investment.trade'))
        if (row.type === 'transfer') {
          return new Big(row.amount || 0).gt(0) ? t('transactions.types.transfer_in') : t('transactions.types.transfer_out')
        }
        return row.type
      }
      return getTypeName(a).localeCompare(getTypeName(b))
    },
    render(row: any) {
      if (row.is_investment) {
        const investmentType = (row.original_txn?.type || t('transactions.investment.trade')).toUpperCase()
        return h(NTag, {
          type: row.type === 'expense' ? 'error' : 'success',
          size: 'small',
          round: true,
          bordered: false,
          style: { fontWeight: 'bold' }
        }, { default: () => investmentType })
      }
      
      let label = t(`transactions.stats.${row.type}`) || row.type.charAt(0).toUpperCase() + row.type.slice(1)
      let tagType = typeTagType[row.type as Transaction['type']]

      if (row.type === 'transfer') {
        const isPositive = new Big(row.amount || 0).gt(0)
        label = isPositive ? t('transactions.types.transfer_in') : t('transactions.types.transfer_out')
        tagType = isPositive ? 'success' : 'error'
      }

      return h(NTag, { type: tagType, size: 'small', round: true }, { default: () => label })
    },
  },
  {
    title: t('transactions.columns.status'),
    key: 'status',
    width: 110,
    render(row) {
      const label = row.status.charAt(0).toUpperCase() + row.status.slice(1)
      return h(NTag, { type: statusTagType[row.status], size: 'small' }, { default: () => label })
    },
  },
  {
    title: t('transactions.columns.amount'),
    key: 'amount',
    width: 130,
    align: 'right',
    sorter: (a, b) => new Big(a.amount).minus(b.amount).toNumber(),
    render(row) {
      const isNegative = new Big(row.amount || 0).lt(0)
      return h(
        'span',
        {
          style: {
            fontVariantNumeric: 'tabular-nums',
            fontWeight: '500',
            color: isNegative ? '#d03050' : '#18a058',
          },
        },
        formatCurrency(row.amount, row.currency_code)
      )
    },
  },
  {
    title: t('transactions.columns.actions'),
    key: 'actions',
    width: 120,
    align: 'center',
    render(row) {
      return h(NSpace, { size: 'small', justify: 'center' }, {
        default: () => [
          h(
            NButton,
            { size: 'small', quaternary: true, type: 'primary', onClick: () => emit('edit', row) },
            { default: () => t('common.edit') }
          ),
          h(
            NDropdown,
            {
              trigger: 'click',
              options: moreOptions(row),
              onSelect: (key: string) => handleMenuSelect(key, row),
            },
            {
              default: () => h(NButton, { size: 'small', quaternary: true }, { default: () => '•••' }),
            }
          ),
        ]
      })
    },
  },
])
</script>

<template>
  <div class="transaction-list">
    <!-- Filters bar -->
    <div class="filters-bar">
      <NH3 style="margin: 0; flex-shrink: 0; width: 100%">{{ $t('transactions.title') }}</NH3>

      <NInput
v-model:value="filterSearchQuery" :placeholder="$t('transactions.filters.search_placeholder')" size="small" clearable
        style="width: 220px" @input="applyFilterDebounced" />

      <NSelect
v-model:value="filterCategoryId" :options="categoryOptions" style="width: 180px" size="small"
        :loading="categories.length === 0 && filterCategoryId !== ''" @update:value="applyFilter" />

      <NSelect
v-model:value="filterAccountId" :options="accountOptions" style="width: 160px" size="small"
        :loading="props.accounts.length === 0 && filterAccountId !== ''" @update:value="applyFilter" />

      <NDatePicker
v-model:value="filterDateRange" type="daterange" clearable size="small" style="width: 240px"
        @update:value="applyFilter" />

      <NSelect v-model:value="pageSize" :options="pageSizeOptions" size="small" style="width: 120px" />
    </div>

    <!-- Bulk Action Bar -->
    <div v-if="checkedRowKeys.length > 0" class="bulk-action-bar">
      <span class="bulk-count">
        {{ checkedRowKeys.length === 1 
           ? $t('transactions.actions.item_selected', { count: checkedRowKeys.length }) 
           : $t('transactions.actions.items_selected', { count: checkedRowKeys.length }) 
        }}
      </span>
      <div style="display: flex; gap: 8px; align-items: center">
        <NSelect
v-model:value="bulkCategoryId"
          :options="[{ label: $t('transactions.actions.clear_category'), value: 'null' }, ...categoryOptions.filter(o => o.value !== '' && o.value !== 'uncategorised')]"
          size="small" :placeholder="$t('transactions.actions.select_category')" style="width: 220px" />
        <NButton type="primary" size="small" :disabled="bulkCategoryId === null" @click="handleBulkApply">
          {{ $t('transactions.actions.bulk_apply') }}
        </NButton>
      </div>
    </div>

    <NDataTable 
      v-model:checked-row-keys="checkedRowKeys" 
      v-model:expanded-row-keys="expandedRowKeys"
      :columns="columns" 
      :data="transactions" 
      :bordered="false"
      size="small" 
      :pagination="{ pageSize }" 
      :row-key="(row: Transaction) => row.id" 
      striped 
    />

    <SplitTransactionModal 
      v-model:show="showSplitModal" 
      :transaction="selectedTransactionForSplit"
      @success="applyFilter"
    />
  </div>
</template>

<style scoped>
.transaction-list {
  padding: 16px;
}

.filters-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  flex-wrap: wrap;
}

.cell-desc {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.merchant-text {
  font-size: 0.75rem;
  color: #909399;
}

.tags-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-top: 4px;
}

.bulk-action-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: #eaf7ef;
  border: 1px solid #18a058;
  border-radius: 8px;
  padding: 10px 16px;
  margin-bottom: 12px;
}

.bulk-count {
  font-weight: 600;
  color: #18a058;
}
</style>
