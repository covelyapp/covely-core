<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, computed, h, onBeforeUnmount } from 'vue'
import { NDataTable, NInputNumber, NProgress, NTag, type DataTableColumns } from 'naive-ui'
import type { BudgetRow } from './budgetsRepo'
import { useFormatting } from '@/services/formattingService'
import Big from 'big.js'

const props = defineProps<{
  rows: BudgetRow[]
  yearMonth: string
  saving: boolean
}>()

const emit = defineEmits<{
  upsert: [categoryId: string, amount: string]
  remove: [id: string]
}>()

const { formatCurrency } = useFormatting()
const { t } = useI18n()

// Track local edits per row while user is typing
const localEdits = ref<Record<string, number | null>>({})

function getLocalAmount(row: BudgetRow): number | null {
  if (row.category_id in localEdits.value) {
    return localEdits.value[row.category_id]
  }
  return row.budget ? parseFloat(row.budget) : null
}

let saveTimeout: any = null

function onInput(row: BudgetRow, value: number | null) {
  localEdits.value[row.category_id] = value
  
  // Debounced auto-save
  if (saveTimeout) clearTimeout(saveTimeout)
  saveTimeout = setTimeout(() => {
    const val = localEdits.value[row.category_id]
    if (val !== undefined) {
      const amountStr = (val ?? 0).toFixed(4)
      emit('upsert', row.category_id, amountStr)
      delete localEdits.value[row.category_id]
    }
  }, 1000)
}

function onBlur(row: BudgetRow) {
  if (saveTimeout) clearTimeout(saveTimeout)
  const val = localEdits.value[row.category_id]
  if (val === undefined) return  // no change made
  const amountStr = (val ?? 0).toFixed(4)
  emit('upsert', row.category_id, amountStr)
  delete localEdits.value[row.category_id]
}

function flushEdits() {
  if (saveTimeout) clearTimeout(saveTimeout)
  Object.entries(localEdits.value).forEach(([categoryId, val]) => {
    const amountStr = (val ?? 0).toFixed(4)
    emit('upsert', categoryId, amountStr)
  })
  localEdits.value = {}
}

onBeforeUnmount(flushEdits)

function fmt(val: string | number): string {
  return formatCurrency(val)
}

const columns = computed<DataTableColumns<BudgetRow>>(() => [
  {
    title: t('budgets.columns.category'),
    key: 'category_name',
    minWidth: 160,
  },
  {
    title: t('budgets.columns.budget'),
    key: 'budget',
    width: 160,
    render(row) {
      const elements = [
        h(NInputNumber, {
          value: getLocalAmount(row),
          placeholder: t('budgets.set_budget_placeholder'),
          showButton: false,
          precision: 2,
          min: 0,
          size: 'small',
          style: 'width: 140px',
          disabled: props.saving,
          onUpdateValue: (v: number | null) => onInput(row, v),
          onBlur: () => onBlur(row),
        })
      ]
      
      if (row.rollover_enabled && new Big(row.rollover_amount).gt(0)) {
        elements.push(h('div', {
          style: { fontSize: '0.7rem', color: '#18a058', marginTop: '2px', fontWeight: 600 }
        }, `+ ${fmt(row.rollover_amount)} rollover`))
      }
      
      return h('div', {}, elements)
    },
  },
  {
    title: t('budgets.columns.spent'),
    key: 'spent',
    width: 130,
    align: 'right',
    render(row) {
      return h('span', {
        style: { fontVariantNumeric: 'tabular-nums', color: '#d03050' }
      }, fmt(row.spent || 0))
    },
  },
  {
    title: t('budgets.columns.remaining'),
    key: 'remaining',
    width: 140,
    align: 'right',
    render(row) {
      const budgeted = new Big(row.effective_budget || 0)
      if (budgeted.eq(0)) {
        return h('span', { style: { color: '#9ca3af', fontStyle: 'italic' } }, '—')
      }
      const remaining = new Big(row.remaining || 0)
      const over = remaining.lt(0)
      return h('span', {
        style: {
          fontVariantNumeric: 'tabular-nums',
          fontWeight: 600,
          color: over ? '#d03050' : '#18a058',
        }
      }, fmt(row.remaining || 0))
    },
  },
  {
    title: t('budgets.columns.progress'),
    key: 'variance_pct',
    width: 170,
    render(row) {
      if (new Big(row.effective_budget || 0).eq(0) || row.variance_pct === null) {
        return h('span', { style: { color: '#9ca3af', fontSize: '0.8rem' } }, t('budgets.no_budget_set'))
      }
      const pct = Math.min(row.variance_pct, 100)
      const over = (row.variance_pct ?? 0) > 100
      return h('div', { style: 'display: flex; align-items: center; gap: 8px' }, [
        h(NProgress, {
          type: 'line',
          percentage: pct,
          showIndicator: false,
          height: 8,
          borderRadius: 4,
          color: over ? '#d03050' : '#18a058',
          railColor: '#f0f0f5',
          style: 'flex: 1; min-width: 80px',
        }),
        h('span', {
          style: {
            fontSize: '0.75rem',
            fontWeight: 600,
            fontVariantNumeric: 'tabular-nums',
            color: over ? '#d03050' : '#8c8fa8',
            minWidth: '36px',
            textAlign: 'right',
          }
        }, `${row.variance_pct}%`),
      ])
    },
  },
  {
    title: '',
    key: 'actions',
    width: 80,
    align: 'right',
    render(row) {
      if (!row.id || new Big(row.spent || 0).gt(0)) return h('span', '')
      return h(NTag, {
        size: 'tiny',
        type: 'error',
        style: 'cursor: pointer',
        onClick: () => row.id && emit('remove', row.id),
      }, { default: () => t('common.delete') })
    },
  },
])
</script>

<template>
  <NDataTable
    :columns="columns"
    :data="rows"
    :row-key="(row: BudgetRow) => row.category_id"
    :bordered="false"
    size="small"
    :pagination="false"
    :loading="saving"
  />
</template>

<style scoped>
/* Added styles for better clarity in the table if needed */
</style>
