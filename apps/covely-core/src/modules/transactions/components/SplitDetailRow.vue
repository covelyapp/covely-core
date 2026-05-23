<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { createTransactionsRepo, type Transaction } from '../transactionsRepo'
import { createCategoriesRepo, type Category } from '@/modules/categories/categoriesRepo'
import { useFormatting } from '@/services/formattingService'
import { useI18n } from 'vue-i18n'
import { NSpin, NEmpty, NText } from 'naive-ui'

const props = defineProps<{
  transactionId: string
}>()

const { t } = useI18n()
const { formatCurrency } = useFormatting()
const txnRepo = createTransactionsRepo()
const catRepo = createCategoriesRepo()

const splits = ref<Transaction[]>([])
const categories = ref<Category[]>([])
const loading = ref(true)

onMounted(async () => {
  try {
    const [splitData, catData] = await Promise.all([
      txnRepo.getSplits(props.transactionId),
      catRepo.list()
    ])
    splits.value = splitData
    categories.value = catData
  } finally {
    loading.value = false
  }
})

function getCategoryName(id: string | null) {
  if (!id) return t('transactions.filters.uncategorised_only').replace(' Only', '')
  return categories.value.find(c => c.id === id)?.name ?? id
}
</script>

<template>
  <div class="split-detail-row">
    <NSpin v-if="loading" size="small" />
    <div v-else-if="splits.length > 0" class="splits-list">
      <div v-for="split in splits" :key="split.id" class="split-item">
        <div class="split-cat">
          <NText depth="3" class="label">{{ $t('common.category') }}</NText>
          <NText strong>{{ getCategoryName(split.category_id) }}</NText>
        </div>
        <div class="split-memo">
          <NText depth="3" class="label">{{ $t('common.memo') }}</NText>
          <NText>{{ split.notes || '—' }}</NText>
        </div>
        <div class="split-amount">
          <NText depth="3" class="label">{{ $t('common.amount') }}</NText>
          <NText strong :type="split.type === 'expense' ? 'error' : 'success'">
            {{ formatCurrency(split.amount, split.currency_code) }}
          </NText>
        </div>
      </div>
    </div>
    <NEmpty v-else size="small" :description="$t('transactions.split.no_splits_found')" />
  </div>
</template>

<style scoped>
.split-detail-row {
  padding: 12px 24px 16px 64px;
  background: rgba(0, 0, 0, 0.015);
  border-bottom: 1px solid #edf2f7;
}

:global(.dark) .split-detail-row {
  background: rgba(255, 255, 255, 0.02);
  border-color: #2d2d30;
}

.splits-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.split-item {
  display: grid;
  grid-template-columns: 200px 1fr 120px;
  gap: 16px;
  align-items: center;
}

.label {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  display: block;
  margin-bottom: 2px;
}
</style>
