<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { AccountWithBalance } from './accountsRepo'
import {
  NDataTable,
  NButton,
  NSpace,
  NTag,
  NCheckbox,
  NH3,
  NDropdown,
  type DataTableColumns,
  type TagProps,
} from 'naive-ui'
import { h, computed } from 'vue'
import { useFormatting } from '@/services/formattingService'
import Big from 'big.js'

defineProps<{
  accounts: AccountWithBalance[]
  showArchived: boolean
}>()

const emit = defineEmits<{
  edit: [account: AccountWithBalance]
  view: [account: AccountWithBalance]
  archive: [account: AccountWithBalance]
  unarchive: [account: AccountWithBalance]
  import: [type: 'csv' | 'qif' | 'ofx', account: AccountWithBalance]
  audit: [account: AccountWithBalance]
  'view-transactions': [account: AccountWithBalance]
  'update:showArchived': [value: boolean]
}>()

const { t } = useI18n()
const { formatCurrency } = useFormatting()

// ── Formatters ─────────────────────────────────────────────────────────────

function formatType(type: string): string {
  return t(`accounts.types.${type}`) || type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

const typeTagType: Record<string, TagProps['type']> = {
  checking: 'info',
  savings: 'success',
  credit_card: 'warning',
  loan: 'default', // Custom color
  investment: 'info',
  property: 'success',
  cash: 'default',
}

const classificationTagType: Record<string, TagProps['type']> = {
  asset: 'success',
  liability: 'error',
}

// ── Columns ────────────────────────────────────────────────────────────────
const columns = computed<DataTableColumns<AccountWithBalance>>(() => [
  {
    title: t('accounts.columns.name'),
    key: 'name',
    minWidth: 160,
    sorter: (a, b) => a.name.localeCompare(b.name),
    render(row) {
      return h('div', { class: 'cell-name' }, [
        h('span', { class: 'name-text' }, row.name),
        row.institution_name
          ? h('span', { class: 'institution-text' }, row.institution_name)
          : null,
      ])
    },
  },
  {
    title: t('accounts.columns.type'),
    key: 'type',
    width: 130,
    sorter: (a, b) => a.type.localeCompare(b.type),
    render(row) {
      const isLoan = row.type === 'loan'
      return h(
        NTag,
        { 
          type: typeTagType[row.type], 
          color: isLoan ? { color: '#f9f0ff', textColor: '#D444F1', borderColor: '#D444F1' } : undefined,
          size: 'small', 
          round: true 
        },
        () => formatType(row.type)
      )
    },
  },
  {
    title: t('accounts.columns.classification'),
    key: 'classification',
    width: 150,
    sorter: (a, b) => a.classification.localeCompare(b.classification),
    render(row) {
      return h(
        NTag,
        { type: classificationTagType[row.classification], size: 'small', round: true },
        () => t(`accounts.classifications.${row.classification}`)
      )
    },
  },
  {
    title: t('accounts.columns.txns'),
    key: 'txn_count',
    width: 100,
    align: 'center',
    sorter: (a, b) => a.txn_count - b.txn_count,
    render(row) {
      return row.txn_count > 0 ? row.txn_count : '—'
    },
  },
  {
    title: t('accounts.columns.balance'),
    key: 'current_balance',
    width: 150,
    align: 'right',
    sorter: (a, b) => new Big(a.current_balance || 0).minus(b.current_balance || 0).toNumber(),
    render(row) {
      const balance = new Big(row.current_balance || 0)
      const isNegative = balance.lt(0)
      const isPositive = balance.gt(0)
      return h(
        'span',
        {
          class: 'balance-current',
          style: {
            color: isNegative ? '#d03050' : isPositive ? '#18a058' : 'inherit',
          },
        },
        formatCurrency(row.current_balance, row.currency_code)
      )
    },
  },
  {
    title: t('accounts.columns.actions'),
    key: 'actions',
    minWidth: 260,
    render(row) {
      return h(NSpace, { size: 'small' }, () => [
        h(
          NButton,
          { size: 'small', type: 'primary', onClick: () => emit('view', row) },
          () => t('accounts.actions.view')
        ),
        h(
          NButton,
          { size: 'small', type: 'primary', ghost: true, onClick: () => emit('edit', row) },
          () => t('accounts.actions.edit')
        ),
        h(
          NButton,
          { size: 'small', type: 'success', ghost: true, onClick: () => emit('view-transactions', row) },
          () => t('accounts.actions.txns')
        ),
        h(
          NDropdown,
          {
            trigger: 'click',
            options: [
              { label: t('common.import_csv'), key: 'csv' },
              { label: t('common.import_qif'), key: 'qif' },
              { label: t('common.import_ofx'), key: 'ofx' },
            ],
            onSelect: (key: 'csv' | 'qif' | 'ofx') => emit('import', key, row),
          },
          {
            default: () => h(NButton, { size: 'small', type: 'info', ghost: true }, () => t('accounts.actions.import')),
          }
        ),
        h(
          NButton,
          { size: 'small', type: 'warning', ghost: true, onClick: () => emit('audit', row) },
          () => t('accounts.actions.audit')
        ),
        row.is_archived === 0
          ? h(
              NButton,
              { size: 'small', secondary: true, onClick: () => emit('archive', row) },
              () => t('accounts.actions.archive')
            )
          : h(
              NButton,
              { size: 'small', secondary: true, onClick: () => emit('unarchive', row) },
              () => t('accounts.actions.unarchive')
            ),
      ])
    },
  },
])
</script>

<template>
  <div class="account-list">
    <div class="list-header">
      <NH3 style="margin: 0">{{ $t('accounts.title') }}</NH3>
      <NCheckbox
        :checked="showArchived"
        @update:checked="emit('update:showArchived', $event)"
      >
        {{ $t('accounts.show_archived') }}
      </NCheckbox>
    </div>

    <NDataTable
      :columns="columns"
      :data="accounts"
      :bordered="false"
      size="small"
      :pagination="accounts.length > 20 ? { pageSize: 20 } : false"
      :row-class-name="(row: AccountWithBalance) => (row.is_archived === 1 ? 'row-archived' : '')"
      :row-key="(row: AccountWithBalance) => row.id"
    />
  </div>
</template>

<style scoped>
.account-list {
  padding: 16px;
}

.list-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.cell-name {
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.name-text {
  font-weight: 500;
}

.institution-text {
  font-size: 0.75rem;
  color: #909399;
}

.cell-balance {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 2px;
}

.balance-current {
  font-weight: 600;
  font-size: 0.9rem;
  font-variant-numeric: tabular-nums;
}

.balance-opening {
  font-size: 0.7rem;
  color: #c0c4cc;
  font-variant-numeric: tabular-nums;
}
</style>

<style>
/* Global: targets row cells rendered outside scoped scope */
.row-archived td {
  opacity: 0.45;
}

.n-data-table-th {
  white-space: nowrap !important;
}
</style>
