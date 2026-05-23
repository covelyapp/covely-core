<script setup lang="ts">
import { ref, onMounted, h, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NDataTable,
  NButton,
  NTag,
  type DataTableColumns
} from 'naive-ui'
import { useFormatting } from '@/services/formattingService'
import Big from 'big.js'
import { createInvestmentTransactionsRepo, type InvestmentTransaction } from './investmentTransactionsRepo'
import { type Account } from '@/modules/accounts/accountsRepo'

const props = defineProps<{
  securityId: string
  securityName: string
  accounts: Account[]
}>()

const emit = defineEmits<{
  edit: [transaction: InvestmentTransaction]
  deleted: []
}>()

const { t } = useI18n()
const repo = createInvestmentTransactionsRepo()
const transactions = ref<InvestmentTransaction[]>([])
const loading = ref(false)

const accountMap = computed(() => new Map(props.accounts.map(a => [a.id, a])))

async function loadTransactions() {
  loading.value = true
  try {
    transactions.value = await repo.list({ security_id: props.securityId })
  } finally {
    loading.value = false
  }
}

onMounted(loadTransactions)

const { formatCurrency } = useFormatting()

const columns = computed<DataTableColumns<InvestmentTransaction>>(() => [
  { title: t('wealth.securities.txn_list.columns.date'), key: 'occurred_on', width: 100 },
  { 
    title: t('wealth.securities.txn_list.columns.type'), 
    key: 'type',
    width: 80,
    render: (r) => h(NTag, { 
      type: r.type === 'buy' ? 'success' : 'warning', 
      size: 'small',
      round: true,
      tertiary: true
    }, { default: () => t(`wealth.form.types.${r.type}`).toUpperCase() })
  },
  { 
    title: t('wealth.securities.txn_list.columns.account'), 
    key: 'account_id',
    render: (r) => accountMap.value.get(r.account_id)?.name || t('wealth.securities.txn_list.unknown_acc')
  },
  { title: t('wealth.securities.txn_list.columns.units'), key: 'units', align: 'right', width: 80 },
  { title: t('wealth.securities.txn_list.columns.price'), key: 'price', align: 'right', width: 100, render: (r) => r.price ? formatCurrency(r.price) : '-' },
  { title: t('wealth.securities.txn_list.columns.total'), key: 'amount', align: 'right', width: 110, render: (r) => formatCurrency(new Big(r.amount || 0).abs().toString()) },
  {
    title: t('wealth.securities.txn_list.columns.actions'),
    key: 'actions',
    width: 70,
    align: 'center',
    render: (r) => h(NButton, { 
      size: 'tiny', 
      quaternary: true,
      type: 'primary',
      onClick: () => emit('edit', r) 
    }, { default: () => t('wealth.securities.txn_list.actions.edit') })
  }
])

defineExpose({ refresh: loadTransactions })
</script>

<template>
  <div class="security-transactions">
    <div v-if="transactions.length > 0">
      <NDataTable
        :columns="columns"
        :data="transactions"
        :loading="loading"
        size="small"
        :max-height="400"
        scroll-x="600"
      />
    </div>
    <div v-else-if="!loading" style="padding: 24px; text-align: center; color: #999">
      {{ $t('wealth.securities.txn_list.empty') }}
    </div>
  </div>
</template>

<style scoped>
.security-transactions {
  min-height: 200px;
}
</style>
