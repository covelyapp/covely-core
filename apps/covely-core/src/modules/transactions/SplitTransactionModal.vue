<script setup lang="ts">
import { ref, computed, watch, h } from 'vue'
import { useI18n } from 'vue-i18n'
import Big from 'big.js'
import {
  NModal,
  NButton,
  NSpace,
  NDataTable,
  NInputNumber,
  NSelect,
  NInput,
  NText,
  NIcon,
  useMessage,
  type DataTableColumns
} from 'naive-ui'
import { TrashOutline, AddOutline, InformationCircleOutline } from '@vicons/ionicons5'
import { createTransactionsRepo, type Transaction } from './transactionsRepo'
import { createCategoriesRepo, type Category } from '@/modules/categories/categoriesRepo'
import { useFormatting } from '@/services/formattingService'
import { usePreferences } from '@/composables/usePreferences'

const props = defineProps<{
  show: boolean
  transaction: Transaction | null
}>()

const emit = defineEmits<{
  'update:show': [value: boolean]
  'success': []
}>()

const { t } = useI18n()
const message = useMessage()
const { formatCurrency } = useFormatting()
const txnRepo = createTransactionsRepo()
const catRepo = createCategoriesRepo()

// ── State ──────────────────────────────────────────────────────────────────
const categories = ref<Category[]>([])
const splits = ref<{ id: string; category_id: string; amount: number; notes: string }[]>([])
const loading = ref(false)
const { isDark } = usePreferences()

// ── Options ────────────────────────────────────────────────────────────────
const categoryOptions = computed(() => {
  const options = categories.value.map(c => {
    let label = c.name
    let sortName = c.name
    if (c.parent_id) {
      const parent = categories.value.find(p => p.id === c.parent_id)
      if (parent) {
        label = `${parent.name} > ${c.name}`
        sortName = `${parent.name} ${c.name}`
      }
    }
    const emoji = c.kind === 'income' ? '🟢' : '🔴'
    return { 
      label: `${emoji} ${label}`, 
      value: c.id,
      kind: c.kind,
      sortName: sortName.toLowerCase()
    }
  })

  options.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'expense' ? -1 : 1
    return a.sortName.localeCompare(b.sortName)
  })

  return options
})

// ── Calculations ───────────────────────────────────────────────────────────
const totalAmount = computed(() => new Big(props.transaction?.amount || '0'))
const currentSplitTotal = computed(() => 
  splits.value.reduce((sum, s) => sum.plus(new Big(s.amount || 0)), new Big(0))
)
const remainingAmount = computed(() => totalAmount.value.minus(currentSplitTotal.value))
const isBalanced = computed(() => currentSplitTotal.value.eq(totalAmount.value))

// ── Methods ────────────────────────────────────────────────────────────────
async function loadData() {
  categories.value = await catRepo.list()
  if (props.transaction) {
    const existingSplits = await txnRepo.getSplits(props.transaction.id)
    if (existingSplits.length > 0) {
      splits.value = existingSplits.map(s => ({
        id: s.id,
        category_id: s.category_id || '',
        amount: parseFloat(s.amount),
        notes: s.notes || ''
      }))
    } else {
      // Default to one row with the full amount
      splits.value = [{
        id: crypto.randomUUID(),
        category_id: props.transaction.category_id || '',
        amount: parseFloat(props.transaction.amount),
        notes: ''
      }]
    }
  }
}

function addRow() {
  const amount = remainingAmount.value.gt(0) ? remainingAmount.value.toNumber() : 0
  splits.value.push({
    id: crypto.randomUUID(),
    category_id: '',
    amount: amount,
    notes: ''
  })
}

function removeRow(index: number) {
  if (splits.value.length > 1) {
    splits.value.splice(index, 1)
  }
}

async function handleSave() {
  if (!props.transaction) return
  if (!isBalanced.value) {
    message.error(t('transactions.split.unbalanced_error'))
    return
  }

  // Validate all rows have categories
  if (splits.value.some(s => !s.category_id)) {
    message.error(t('transactions.split.category_required'))
    return
  }

  loading.value = true
  try {
    await txnRepo.applySplits(props.transaction.id, splits.value.map(s => ({
      category_id: s.category_id,
      amount: s.amount.toFixed(4),
      notes: s.notes
    })))
    message.success(t('transactions.split.success'))
    emit('success')
    emit('update:show', false)
  } catch (e: any) {
    message.error(e.message || 'Failed to apply splits')
  } finally {
    loading.value = false
  }
}

// ── Columns ────────────────────────────────────────────────────────────────
const columns: DataTableColumns<any> = [
  {
    title: t('common.category'),
    key: 'category_id',
    render(row, index) {
      return h(NSelect, {
        value: row.category_id,
        options: categoryOptions.value,
        placeholder: t('common.select_category'),
        filterable: true,
        size: 'small',
        'onUpdate:value': (v: string) => { splits.value[index].category_id = v }
      })
    }
  },
  {
    title: t('common.memo'),
    key: 'notes',
    render(row, index) {
      return h(NInput, {
        value: row.notes,
        placeholder: t('common.notes'),
        size: 'small',
        'onUpdate:value': (v: string) => { splits.value[index].notes = v }
      })
    }
  },
  {
    title: t('common.amount'),
    key: 'amount',
    width: 150,
    render(row, index) {
      return h(NInputNumber, {
        value: row.amount,
        showButton: false,
        size: 'small',
        precision: 2,
        'onUpdate:value': (v: number | null) => { splits.value[index].amount = v || 0 }
      })
    }
  },
  {
    title: '',
    key: 'actions',
    width: 60,
    align: 'center',
    render(_, index) {
      return h(NButton, {
        quaternary: true,
        circle: true,
        type: 'error',
        size: 'small',
        onClick: () => removeRow(index)
      }, { default: () => h(NIcon, null, { default: () => h(TrashOutline) }) })
    }
  }
]

watch(() => props.show, (val) => {
  if (val) loadData()
})

</script>

<template>
  <NModal
    :show="show"
    preset="card"
    :title="$t('transactions.actions.split')"
    style="width: 800px; max-width: 95vw"
    :mask-closable="false"
    @update:show="$emit('update:show', $event)"
  >
    <div class="split-modal-content">
      <!-- Parent Summary -->
      <div v-if="transaction" class="parent-summary" :class="{ 'dark': isDark }">
        <div class="summary-item">
          <label>{{ $t('common.date') }}</label>
          <span>{{ transaction.occurred_on }}</span>
        </div>
        <div class="summary-item">
          <label>{{ $t('common.payee') }}</label>
          <span>{{ transaction.merchant_name || transaction.description || '—' }}</span>
        </div>
        <div class="summary-item total">
          <label>{{ $t('common.total') }}</label>
          <span :class="transaction.type">{{ formatCurrency(transaction.amount) }}</span>
        </div>
      </div>

      <div class="split-table-container">
        <NDataTable
          :columns="columns"
          :data="splits"
          :bordered="false"
          size="small"
        />
      </div>

      <div class="split-footer" :class="{ 'dark': isDark }">
        <div class="remaining-info">
          <NSpace vertical :size="0">
            <NText depth="3" style="font-size: 12px; font-weight: 600; text-transform: uppercase;">
              {{ $t('transactions.split.remaining') }}
            </NText>
            <NText 
              :type="isBalanced ? 'success' : 'error'" 
              strong 
              style="font-size: 18px;"
            >
              {{ formatCurrency(remainingAmount.toFixed(4)) }}
            </NText>
          </NSpace>
          <div v-if="!isBalanced" class="unbalanced-hint">
             <NIcon size="16" style="margin-right: 4px"><InformationCircleOutline /></NIcon>
             {{ $t('transactions.split.unbalanced_hint') }}
          </div>
        </div>

        <NSpace>
          <NButton secondary @click="addRow">
            <template #icon><NIcon><AddOutline /></NIcon></template>
            {{ $t('transactions.split.add_line') }}
          </NButton>
          <NButton 
            type="primary" 
            :loading="loading" 
            :disabled="!isBalanced"
            @click="handleSave"
          >
            {{ $t('transactions.actions.save_changes') }}
          </NButton>
        </NSpace>
      </div>
    </div>
  </NModal>
</template>

<style scoped>
.split-modal-content {
  display: flex;
  flex-direction: column;
  gap: 24px;
}

.parent-summary {
  display: flex;
  gap: 32px;
  padding: 16px;
  background: #f8f9fa;
  border-radius: 12px;
  border: 1px solid #edf2f7;
}

.parent-summary.dark {
  background: #1e1e22;
  border-color: #2d2d30;
}

.summary-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.summary-item label {
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  color: #8c8fa8;
  letter-spacing: 0.05em;
}

.summary-item span {
  font-weight: 600;
  font-size: 1rem;
}

.summary-item.total span.expense {
  color: #d03050;
}
.summary-item.total span.income {
  color: #18a058;
}

.split-table-container {
  min-height: 200px;
}

.split-footer {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  padding-top: 16px;
  border-top: 1px solid #edf2f7;
}

.split-footer.dark {
  border-color: #2d2d30;
}

.remaining-info {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.unbalanced-hint {
  font-size: 12px;
  color: #d03050;
  display: flex;
  align-items: center;
}
</style>
