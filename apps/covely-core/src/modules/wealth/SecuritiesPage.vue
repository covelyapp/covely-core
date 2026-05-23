<script setup lang="ts">
import { ref, onMounted, computed, h, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NButton,
  NDataTable,
  NSpace,
  NModal,
  NPopconfirm,
  useMessage,
  NH2,
  NText,
  NTag
} from 'naive-ui'
import { createSecuritiesRepo, type Security } from './securitiesRepo'
import SecurityForm from './SecurityForm.vue'
import PriceHistoryForm from './PriceHistoryForm.vue'
import { fetchPriceFromYahoo } from '@/services/yahooFinanceService'
import { useFormatting } from '@/services/formattingService'
import { useNavigation } from '@/composables/useNavigation'

const { t } = useI18n()
const securitiesRepo = createSecuritiesRepo()
const message = useMessage()
const { formatCurrency } = useFormatting()
const { triggerAssetForm, triggerPriceSync } = useNavigation()



const securities = ref<Security[]>([])
const latestPrices = ref<Map<string, string>>(new Map())
const loading = ref(false)

const showFormModal = ref(false)
const showPriceModal = ref(false)
const editingSecurity = ref<Security | null>(null)
const selectedSecurityForPrice = ref<Security | null>(null)

async function loadData() {
  loading.value = true
  try {
    const [sList, pMap] = await Promise.all([
      securitiesRepo.list(),
      securitiesRepo.getLatestPrices()
    ])
    securities.value = sList
    latestPrices.value = pMap
  } finally {
    loading.value = false
  }
}

onMounted(loadData)

const columns = computed(() => [
  { title: t('wealth.securities.columns.symbol'), key: 'symbol', sorter: 'default' as const },
  { title: t('wealth.securities.columns.name'), key: 'name', sorter: 'default' as const },
  {
    title: t('wealth.securities.columns.type'),
    key: 'type',
    render: (r: Security) => {
      const typeMap: Record<string, string> = {
        stock: t('wealth.securities.types.stock'),
        mf_etf: t('wealth.securities.types.mf_etf'),
        bonds: t('wealth.securities.types.bonds'),
        commodities: t('wealth.securities.types.commodities'),
        stock_etf: t('wealth.securities.types.stock_etf'),
        crypto: t('wealth.securities.types.crypto'),
        managed_fund: t('wealth.securities.types.managed_fund'),
        cash: t('wealth.securities.types.cash'),
        other: t('wealth.securities.types.other')
      }
      return h(NTag, { size: 'small', type: 'info' }, { default: () => typeMap[r.type] || r.type })
    }
  },
  { 
    title: t('wealth.securities.columns.latest_price'), 
    key: 'price',
    render: (r: Security) => {
      const p = latestPrices.value.get(r.id)
      return p !== undefined ? formatCurrency(p) : '-'
    }
  },
  {
    title: t('wealth.securities.columns.actions'),
    key: 'actions',
    align: 'right' as const,
    render(r: Security) {
      return h(NSpace, { justify: 'end' }, () => [
        h(NButton, { size: 'small', onClick: () => { selectedSecurityForPrice.value = r; showPriceModal.value = true } }, { default: () => t('wealth.securities.actions.update_price') }),
        h(NButton, { size: 'small', onClick: () => { editingSecurity.value = r; showFormModal.value = true } }, { default: () => t('wealth.securities.actions.edit') }),
        h(NPopconfirm, { onPositiveClick: () => handleDelete(r.id) }, {
          default: () => t('wealth.securities.delete_confirm', { symbol: r.symbol }),
          trigger: () => h(NButton, { size: 'small', type: 'error', ghost: true }, { default: () => t('wealth.securities.actions.delete') })
        })
      ])
    }
  }
])

async function handleDelete(id: string) {
  await securitiesRepo.remove(id)
  message.success(t('wealth.securities.messages.removed'))
  await loadData()
}

async function handleFormSubmit(data: any) {
  if (editingSecurity.value) {
    await securitiesRepo.update(editingSecurity.value.id, data)
    message.success(t('wealth.securities.messages.updated'))
  } else {
    await securitiesRepo.create(data)
    message.success(t('wealth.securities.messages.added'))
  }
  showFormModal.value = false
  await loadData()
}

async function handlePriceSubmit(price: string, date: string) {
  if (!selectedSecurityForPrice.value) return
  await securitiesRepo.addPriceSnapshot(selectedSecurityForPrice.value.id, price, date)
  message.success(t('wealth.securities.messages.price_updated'))
  showPriceModal.value = false
  await loadData()
}

async function handleSyncPrices() {
  loading.value = true
  let successCount = 0
  let failCount = 0
  const dateStr = new Date().toISOString().split('T')[0]

  try {
    for (const s of securities.value) {
      if (s.type === 'cash' || !s.symbol) continue

      try {
        const data = await fetchPriceFromYahoo(s.symbol)
        await securitiesRepo.addPriceSnapshot(s.id, data.price, dateStr)
        successCount++
      } catch (e) {
        console.error(`Sync failed for ${s.symbol}:`, e)
        failCount++
      }
    }
    
    if (failCount > 0) {
      message.warning(t('wealth.securities.messages.sync_finished', { success: successCount, fail: failCount }))
    } else {
      message.success(t('wealth.securities.messages.sync_success_multi', { count: successCount }))
    }
  } finally {
    loading.value = false
    await loadData()
  }
}

function openCreate() {
  editingSecurity.value = null
  showFormModal.value = true
}

watch(triggerAssetForm, (val) => {
  if (val) {
    openCreate()
    triggerAssetForm.value = false
  }
}, { immediate: true })

watch(triggerPriceSync, (val) => {
  if (val) {
    handleSyncPrices()
    triggerPriceSync.value = false
  }
}, { immediate: true })
</script>

<template>
  <div class="securities-page page-container">
    <div class="header">
      <div>
        <NH2 style="margin: 0">{{ $t('wealth.securities.title') }}</NH2>
        <NText depth="3">{{ $t('wealth.securities.subtitle') }}</NText>
      </div>
      <NSpace>
        <NButton :loading="loading" ghost type="primary" @click="handleSyncPrices">
          {{ $t('wealth.securities.sync_prices') }}
        </NButton>
        <NButton type="primary" @click="openCreate">{{ $t('wealth.securities.add_new') }}</NButton>
      </NSpace>
    </div>

    <NDataTable
      :columns="columns"
      :data="securities"
      :loading="loading"
      :bordered="true"
      style="margin-top: 24px"
    />

    <NModal v-model:show="showFormModal" preset="card" style="width: 500px" :title="editingSecurity ? $t('wealth.securities.edit_asset') : $t('wealth.securities.add_new')">
      <SecurityForm
        :editing-security="editingSecurity"
        @submit="handleFormSubmit"
        @cancel="showFormModal = false"
      />
    </NModal>

    <NModal v-model:show="showPriceModal" preset="card" style="width: 400px" :title="$t('wealth.securities.update_price')">
      <PriceHistoryForm
        v-if="selectedSecurityForPrice"
        :security-id="selectedSecurityForPrice.id"
        :security-name="selectedSecurityForPrice.name"
        @submit="handlePriceSubmit"
        @cancel="showPriceModal = false"
      />
    </NModal>
  </div>
</template>

<style scoped>
.page-container {
  padding: 24px;
}
.header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}
</style>
