<script setup lang="ts">
import { ref, onMounted, h, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NGrid,
  NGi,
  NCard,
  NStatistic,
  NDataTable,
  NSpace,
  NButton,
  NModal,
  NTabs,
  NTabPane,
  NText
} from 'naive-ui'
import { useFormatting } from '@/services/formattingService'
import Big from 'big.js'
import { calculatePortfolio, type PortfolioSummary, type Holding } from './HoldingsService'
import { createAccountsRepo, type Account } from '@/modules/accounts/accountsRepo'
import { createSecuritiesRepo, type Security } from './securitiesRepo'
import InvestmentTradeForm from './InvestmentTradeForm.vue'
import SecuritiesPage from './SecuritiesPage.vue'
import VChart from 'vue-echarts'
import { use } from 'echarts/core'
import { CanvasRenderer } from 'echarts/renderers'
import { PieChart } from 'echarts/charts'
import { TitleComponent, TooltipComponent, LegendComponent } from 'echarts/components'
import FeatureGate from '@/components/FeatureGate.vue'
import ProBadge from '@/components/ProBadge.vue'
import { useNavigation } from '@/composables/useNavigation'
import { useAccountRefresh } from '@/composables/useAccountRefresh'

use([CanvasRenderer, PieChart, TitleComponent, TooltipComponent, LegendComponent])

const { t } = useI18n()
const portfolioSummary = ref<PortfolioSummary | null>(null)
const accounts = ref<Account[]>([])
const securities = ref<Security[]>([])
const loading = ref(false)
const showTradeModal = ref(false)

const { triggerWealthSetup, wealthTab } = useNavigation()
const { accountRefreshVersion } = useAccountRefresh()

const activeTab = ref(wealthTab.value)

const isMounted = ref(false)
onMounted(() => {
  isMounted.value = true
})

// Sync internal tab if global state changes
watch(wealthTab, (newVal) => {
  activeTab.value = newVal
})

// Sync global state if user clicks directly on a tab in this page
watch(activeTab, (newVal) => {
  if (isMounted.value) {
    wealthTab.value = newVal
  }
})

watch(triggerWealthSetup, (val) => {
  if (val) {
    showTradeModal.value = true
    triggerWealthSetup.value = false // Reset
  }
})

watch(accountRefreshVersion, loadData)

async function loadData() {
  loading.value = true
  try {
    const [p, a, s] = await Promise.all([
      calculatePortfolio(),
      createAccountsRepo().list(),
      createSecuritiesRepo().list()
    ])
    portfolioSummary.value = p
    accounts.value = a
    securities.value = s
  } finally {
    loading.value = false
  }
}

onMounted(loadData)

const allocationOptions = computed(() => {
  if (!portfolioSummary.value) return {}

  const data = portfolioSummary.value.holdings.map(h => ({
    name: h.security?.symbol || t('wealth.holdings.unknown'),
    value: parseFloat(h.marketValue || '0')
  }))

  return {
    tooltip: { 
      trigger: 'item',
      formatter: (params: any) => `${params.name}: ${formatCurrency(params.value)} (${params.percent}%)`
    },
    legend: { bottom: '0%', left: 'center', icon: 'circle' },
    series: [
      {
        name: t('wealth.allocation.chart_asset'),
        type: 'pie',
        radius: ['40%', '70%'],
        avoidLabelOverlap: false,
        itemStyle: { borderRadius: 10, borderColor: '#fff', borderWidth: 2 },
        label: { show: false },
        data
      }
    ]
  }
})

const typeAllocationOptions = computed(() => {
  if (!portfolioSummary.value) return {}

  const typeMap = new Map<string, number>()
  for (const h of portfolioSummary.value.holdings) {
    const typeLabel = h.security?.type 
      ? t(`wealth.securities.types.${h.security.type}`) 
      : t('wealth.allocation.other')
    const currentVal = typeMap.get(typeLabel) || 0
    typeMap.set(typeLabel, currentVal + parseFloat(h.marketValue || '0'))
  }

  const data = Array.from(typeMap.entries()).map(([name, value]) => ({ name, value }))

  return {
    tooltip: { 
      trigger: 'item',
      formatter: (params: any) => `${params.name}: ${formatCurrency(params.value)} (${params.percent}%)`
    },
    legend: { bottom: '0%', left: 'center', icon: 'circle' },
    series: [
      {
        name: t('wealth.allocation.chart_type'),
        type: 'pie',
        radius: ['40%', '70%'],
        avoidLabelOverlap: false,
        itemStyle: { borderRadius: 10, borderColor: '#fff', borderWidth: 2 },
        label: { show: false },
        data
      }
    ]
  }
})

const activeAllocTab = ref('asset')

const { formatCurrency } = useFormatting()

const columns = computed(() => [
  {
    title: t('wealth.holdings.columns.asset'),
    key: 'security',
    render: (r: Holding) => h('div', {}, [
      h('div', { style: 'font-weight: 600' }, r.security?.symbol || t('wealth.holdings.unknown')),
      h('div', { style: 'font-size: 12px; color: #666' }, r.security?.name || '')
    ])
  },
  { title: t('wealth.holdings.columns.units'), key: 'units', render: (r: Holding) => r.units.toLocaleString() },
  { title: t('wealth.holdings.columns.avg_cost'), key: 'avgCost', render: (r: Holding) => formatCurrency(r.avgCost) },
  { title: t('wealth.holdings.columns.price'), key: 'price', render: (r: Holding) => formatCurrency(r.marketPrice) },
  {
    title: t('wealth.holdings.columns.value'),
    key: 'value',
    render: (r: Holding) => h('div', { style: 'font-weight: 600' }, formatCurrency(r.marketValue))
  },
  {
    title: t('wealth.holdings.columns.gl_unrealized'),
    key: 'unrealized',
    render: (r: Holding) => {
      const color = new Big(r.unrealizedGain || 0).gte(0) ? '#18a058' : '#d03050'
      return h('div', { style: { color } }, [
        h('div', {}, (new Big(r.unrealizedGain || 0).gt(0) ? '+' : '') + formatCurrency(r.unrealizedGain || 0)),
        h('div', { style: 'font-size: 12px' }, `${r.unrealizedGainPercent.toFixed(2)}%`)
      ])
    }
  },
  {
    title: '',
    key: 'actions',
    width: 80,
    render: (r: Holding) => h(NButton, {
      size: 'tiny',
      quaternary: true,
      onClick: () => handleViewTransactions(r)
    }, { default: () => t('wealth.holdings.view_action') })
  }
])

import SecurityTransactionsModal from './SecurityTransactionsModal.vue'
import { type InvestmentTransaction } from './investmentTransactionsRepo'

const showTransactionsModal = ref(false)
const selectedSecurityId = ref<string | null>(null)
const selectedSecurityName = ref('')
const selectedTransaction = ref<InvestmentTransaction | null>(null)
const showEditModal = ref(false)

function handleViewTransactions(holding: Holding) {
  selectedSecurityId.value = holding.securityId
  selectedSecurityName.value = holding.security?.name || holding.securityId
  showTransactionsModal.value = true
}

function handleEditTransaction(txn: InvestmentTransaction) {
  selectedTransaction.value = txn
  showEditModal.value = true
}

async function onEditSuccess() {
  showEditModal.value = false
  // All modifications should refresh the main view
  await loadData()
}
</script>

<template>
  <div class="wealth-page">
    <NTabs v-model:value="activeTab" type="line" animated style="height: 100%">
      <NTabPane name="portfolio" :tab="$t('wealth.tabs.portfolio')">
        <div class="tab-content">
          <div class="header">
            <h2 style="margin: 0">{{ $t('wealth.overview') }}</h2>
            <NSpace>
              <NButton :loading="loading" @click="loadData">{{ $t('wealth.refresh') }}</NButton>
              <NButton type="primary" @click="showTradeModal = true">{{ $t('wealth.record_trade') }}</NButton>
            </NSpace>
          </div>

          <NGrid :cols="4" x-gap="12" style="margin-top: 24px">
            <NGi>
              <NCard size="small">
                <NStatistic :label="$t('wealth.kpi.portfolio_value')">
                  <NText type="primary" strong>
                    {{ formatCurrency(portfolioSummary?.totalValue || 0) }}
                  </NText>
                </NStatistic>
              </NCard>
            </NGi>
            <NGi>
              <NCard size="small">
                <NStatistic :label="$t('wealth.kpi.cost_basis')">
                  {{ formatCurrency(portfolioSummary?.totalCostBasis || 0) }}
                </NStatistic>
              </NCard>
            </NGi>
            <NGi>
              <NCard size="small">
                <NStatistic :label="$t('wealth.kpi.unrealized_gl')">
                  <NText :type="new Big(portfolioSummary?.totalUnrealizedGain || 0).gte(0) ? 'success' : 'error'">
                    {{ new Big(portfolioSummary?.totalUnrealizedGain || 0).gt(0) ? '+' : '' }}{{
                      formatCurrency(portfolioSummary?.totalUnrealizedGain || 0) }}
                  </NText>
                </NStatistic>
              </NCard>
            </NGi>
            <NGi>
              <NCard size="small">
                <NStatistic :label="$t('wealth.kpi.realized_gl')">
                  <NText :type="new Big(portfolioSummary?.totalRealizedGain || 0).gte(0) ? 'success' : 'error'">
                    {{ new Big(portfolioSummary?.totalRealizedGain || 0).gt(0) ? '+' : '' }}{{
                      formatCurrency(portfolioSummary?.totalRealizedGain || 0) }}
                  </NText>
                </NStatistic>
              </NCard>
            </NGi>
          </NGrid>

          <NGrid :cols="12" x-gap="16" style="margin-top: 24px">
            <NGi :span="8">
              <NCard :title="$t('wealth.holdings.title')" style="height: 100%">
                <NDataTable
:columns="columns" :data="portfolioSummary?.holdings || []" :loading="loading"
                  size="small" />
              </NCard>
            </NGi>
            <NGi :span="4">
              <NCard style="height: 100%">
                <NTabs v-model:value="activeAllocTab" type="segment" size="small">
                  <NTabPane name="asset" :tab="$t('wealth.allocation.by_asset')">
                    <VChart :option="allocationOptions" style="height: 350px" autoresize />
                  </NTabPane>
                  <NTabPane name="type">
                    <template #tab>
                      {{ $t('wealth.allocation.by_type') }}
                      <ProBadge />
                    </template>
                    <FeatureGate
:title="$t('wealth.allocation.title')"
                      :message="$t('wealth.allocation.pro_message')">
                      <VChart :option="typeAllocationOptions" style="height: 350px" autoresize />
                    </FeatureGate>
                  </NTabPane>
                </NTabs>
              </NCard>
            </NGi>
          </NGrid>
        </div>
      </NTabPane>

      <NTabPane name="securities" :tab="$t('wealth.tabs.securities')">
        <div class="tab-content">
          <SecuritiesPage />
        </div>
      </NTabPane>
    </NTabs>

    <NModal v-model:show="showTradeModal" preset="card" style="width: 500px" :title="$t('wealth.modals.record_txn')">
      <InvestmentTradeForm
:accounts="accounts" :securities="securities" @success="showTradeModal = false; loadData()"
        @cancel="showTradeModal = false" />
    </NModal>

    <NModal v-model:show="showTransactionsModal" preset="card" style="width: 750px" :title="$t('wealth.modals.history')">
      <SecurityTransactionsModal
v-if="selectedSecurityId" :security-id="selectedSecurityId"
        :security-name="selectedSecurityName" :accounts="accounts" @edit="handleEditTransaction" />
    </NModal>

    <NModal v-model:show="showEditModal" preset="card" style="width: 500px" :title="$t('wealth.modals.edit_txn')">
      <InvestmentTradeForm
v-if="selectedTransaction" :accounts="accounts" :securities="securities"
        :transaction="selectedTransaction" @success="onEditSuccess" @cancel="showEditModal = false" />
    </NModal>
  </div>
</template>

<style scoped>
.wealth-page {
  height: 100%;
  display: flex;
  flex-direction: column;
}

.tab-content {
  padding: 24px;
  overflow-y: auto;
  height: calc(100vh - 50px);
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
</style>
