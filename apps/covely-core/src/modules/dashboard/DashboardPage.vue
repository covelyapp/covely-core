<script setup lang="ts">
import { ref, onMounted, watch, h, computed } from 'vue'
import { 
  NAlert, NGrid, NGridItem, NRadioGroup, NRadioButton, NButton, NIcon, 
  useMessage, NCard, NDataTable, NModal, NSpace, NTooltip,
  type DataTableColumns
} from 'naive-ui'
import { 
  RefreshOutline, OpenOutline, LockClosedOutline,
  WaterOutline, SpeedometerOutline, InformationCircleOutline,
  RocketOutline, LeafOutline
} from '@vicons/ionicons5'
import { useI18n } from 'vue-i18n'
import { fetchDashboardData, type DashboardData } from '@/services/dashboardService'
import { rebuildWeeklySnapshots } from '@/services/historicalNetWorthService'
import { getCategoryTransactions, type CategoryTransactionDetail } from '@/services/spendingReportService'
import KpiCard from './KpiCard.vue'
import NetWorthChart from './NetWorthChart.vue'
import NetWorthSnapshotPanel from './NetWorthSnapshotPanel.vue'
import AllocationPieChart from './AllocationPieChart.vue'
import SpendingPieChart from './SpendingPieChart.vue'
import UpcomingBills from './UpcomingBills.vue'
import { useAccountRefresh } from '@/composables/useAccountRefresh'
import { usePreferences } from '@/composables/usePreferences'
import { useDataService } from '@/services/dataService'
import { useFormatting } from '@/services/formattingService'
import { createAccountsRepo, type Account, type AccountWithBalance } from '@/modules/accounts/accountsRepo'
import { createTransactionsRepo, type Transaction } from '@/modules/transactions/transactionsRepo'
import { createImportBatchesRepo } from '@/modules/transactions/importBatchesRepo'
import { useNavigation } from '@/composables/useNavigation'
import { useSubscription } from '@/services/subscriptionService'
import TransactionForm from '@/modules/transactions/TransactionForm.vue'

const { t } = useI18n()
const { accountRefreshVersion, triggerAccountRefresh } = useAccountRefresh()
const { preferences } = usePreferences()
const { formatCurrency } = useFormatting()
const { navigateToTransactions } = useNavigation()
const dataService = useDataService()
const txnRepo = createTransactionsRepo()
const accountRepo = createAccountsRepo()
const batchRepo = createImportBatchesRepo()
const { isPro } = useSubscription()

const data = ref<DashboardData | null>(null)
const accounts = ref<Account[]>([])
const error = ref<string | null>(null)
const loading = ref(true)
const refreshing = ref(false)
const wiping = ref(false)
const rangeMonths = ref<number | 'all'>(isPro.value ? 6 : 1)
const message = useMessage()

// ── Modal State ────────────────────────────────────────────────────────────
const showEditModal = ref(false)

// ── Breakdown Modal ──────────────────────────────────────────────────────────
const showDetailModal = ref(false)
const detailLoading = ref(false)
const detailTransactions = ref<CategoryTransactionDetail[]>([])
const selectedCategoryName = ref('')

// ── Allocation Modal ────────────────────────────────────────────────────────
const showAllocationModal = ref(false)
const selectedAllocationType = ref('')
const allocationAccounts = computed(() => {
  if (!selectedAllocationType.value) return []
  // selectedAllocationType is an i18n key like 'accounts.types.investment'
  const type = selectedAllocationType.value.replace('accounts.types.', '').toLowerCase()
  return accounts.value.filter(a => a.type.toLowerCase() === type)
})

const allocationColumns = computed<DataTableColumns<AccountWithBalance>>(() => [
  { title: t('common.name'), key: 'name' },
  { 
    title: t('common.balance'), 
    key: 'current_balance', 
    align: 'right', 
    width: 150,
    render: (row) => h('span', { style: { fontWeight: 'bold' } }, formatCurrency(row.current_balance))
  },
  {
    title: '',
    key: 'actions',
    width: 70,
    align: 'center',
    render: (row) => h(NButton, {
      size: 'small', quaternary: true, type: 'primary',
      onClick: () => navigateToTransactions(row.id)
    }, { default: () => h(NIcon, null, { default: () => h(OpenOutline) }) })
  }
])

const detailColumns = computed<DataTableColumns<CategoryTransactionDetail>>(() => [
  { title: t('common.date'), key: 'occurred_on', width: 100 },
  { title: t('common.account'), key: 'account_name', width: 150 },
  { title: t('common.description'), key: 'description' },
  { 
    title: t('common.amount'), 
    key: 'amount', 
    align: 'right',
    width: 120,
    render: (row) => h('span', { 
      style: { color: row.amount.startsWith('-') ? '#d03050' : '#18a058', fontWeight: 'bold' }
    }, formatCurrency(row.amount))
  },
  {
    title: t('common.actions'),
    key: 'actions',
    width: 70,
    align: 'center',
    render: (row) => h(NButton, {
      size: 'small', quaternary: true, type: 'primary',
      onClick: () => openEditModal(row.id)
    }, { default: () => h(NIcon, null, { default: () => h(OpenOutline) }) })
  }
])

// ── Recent Transactions Table ────────────────────────────────────────────────
const recentColumns = computed<DataTableColumns<Transaction>>(() => [
  { title: t('common.date'), key: 'occurred_on', width: 100 },
  { title: t('common.payee'), key: 'description', ellipsis: { tooltip: true } },
  { 
    title: t('common.amount'), key: 'amount', align: 'right', width: 100,
    render: (row) => h('span', { 
      style: { color: row.type === 'expense' ? '#d03050' : '#18a058', fontWeight: 'bold' }
    }, formatCurrency(row.amount))
  },
  {
    title: '', key: 'actions', width: 40,
    render: (row) => h(NButton, {
      size: 'small', quaternary: true, circle: true,
      onClick: () => openEditModal(row.id)
    }, { default: () => h(NIcon, null, { default: () => h(OpenOutline) }) })
  }
])

// ── Item Editing ──────────────────────────────────────────────────────────────
const editingTxn = ref<Transaction | null>(null)

async function openEditModal(id: string) {
  const txn = await txnRepo.getById(id)
  if (txn) {
    editingTxn.value = txn
    showEditModal.value = true
  }
}

async function handleEditSuccess() {
  showEditModal.value = false
  triggerAccountRefresh()
  await loadDashboard()
}

// ── Handlers ─────────────────────────────────────────────────────────────────
async function loadDashboard() {
  loading.value = true
  try {
    let range: number | 'all' | { startDate: string } = rangeMonths.value

    // Free Tier Gating & Smart Fallback
    if (!isPro.value) {
      // 1. Hard restrict the selector to 1M visually (handled in template)
      // 2. Logic: Default to 1M
      const thirtyDaysAgo = new Date()
      thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
      const thirtyDaysAgoStr = thirtyDaysAgo.toISOString().split('T')[0]

      // Check for imports in the last month
      const batches = await batchRepo.list()
      const recentBatches = batches.filter(b => b.imported_at >= thirtyDaysAgoStr)

      if (recentBatches.length > 0) {
        range = 1
      } else if (batches.length > 0) {
        // Fallback to last 5 imports
        const last5 = batches.slice(0, 5)
        const oldestBatch = last5[last5.length - 1]
        // Get date part from ISO string
        range = { startDate: oldestBatch.imported_at.split('T')[0] }
      } else {
        range = 1
      }
    }

    const [dashData, accountList] = await Promise.all([
      fetchDashboardData(range),
      accountRepo.list(false)
    ])
    data.value = dashData
    accounts.value = accountList
  } catch (e: any) {
    error.value = e.message || String(e)
  } finally {
    loading.value = false
  }
}

async function handleCategoryClick(val: { name: string, id: string | null }) {
  selectedCategoryName.value = val.name
  showDetailModal.value = true
  detailLoading.value = true
  try {
    // Last 30 days as per SpendingPieChart subtitle
    const thirtyDaysAgo = new Date()
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30)
    
    detailTransactions.value = await getCategoryTransactions(
      { fromDate: thirtyDaysAgo.toISOString().split('T')[0], toDate: new Date().toISOString().split('T')[0] },
      val.id, 
      'expense'
    )
  } catch (e) {
    console.error(e)
  } finally {
    detailLoading.value = false
  }
}

function handleAllocationClick(name: string) {
  selectedAllocationType.value = name
  showAllocationModal.value = true
}

async function handleRefreshHistory() {
  refreshing.value = true
  try {
    const months = rangeMonths.value === 'all' ? 120 : (rangeMonths.value as number)
    const count = await rebuildWeeklySnapshots(months)
    message.success(t('dashboard.history_rebuilt', { count }))
    await loadDashboard()
  } catch (e: any) {
    message.error(t('dashboard.history_rebuild_failed', { error: e.message || String(e) }))
  } finally {
    refreshing.value = false
  }
}

async function handleClearDemoData() {
  wiping.value = true
  try {
    await dataService.resetAllData()
    window.location.reload()
  } catch (e: any) {
    message.error(t('dashboard.clear_demo_failed', { error: e.message }))
    wiping.value = false
  }
}

function renderInsight(msg: string): string {
  if (msg.includes('|')) {
    const [key, paramsStr] = msg.split('|')
    try {
      const params = JSON.parse(paramsStr)
      return t(key, params)
    } catch (e) {
      return t(key)
    }
  }
  return t(msg)
}

interface RatioRating {
  label: string
  color: string
}

function getRatioRating(type: 'liquidity' | 'savings' | 'dti' | 'risk', value: number | null): RatioRating {
  if (value === null) return { label: '—', color: '#8c8fa8' }
  
  if (type === 'liquidity') {
    if (value >= 6) return { label: t('dashboard.health.ratings.good'), color: '#18a058' }
    if (value >= 3) return { label: t('dashboard.health.ratings.okay'), color: '#f0a020' }
    if (value >= 1.5) return { label: t('dashboard.health.ratings.to_improve'), color: '#ff6b6b' }
    return { label: t('dashboard.health.ratings.bad'), color: '#d03050' }
  }
  
  if (type === 'savings') {
    if (value >= 20) return { label: t('dashboard.health.ratings.good'), color: '#18a058' }
    if (value >= 10) return { label: t('dashboard.health.ratings.okay'), color: '#f0a020' }
    if (value >= 0) return { label: t('dashboard.health.ratings.to_improve'), color: '#ff6b6b' }
    return { label: t('dashboard.health.ratings.bad'), color: '#d03050' }
  }
  
  if (type === 'dti') {
    if (value <= 30) return { label: t('dashboard.health.ratings.good'), color: '#18a058' }
    if (value <= 36) return { label: t('dashboard.health.ratings.okay'), color: '#f0a020' }
    if (value <= 43) return { label: t('dashboard.health.ratings.to_improve'), color: '#ff6b6b' }
    return { label: t('dashboard.health.ratings.bad'), color: '#d03050' }
  }
  
  if (type === 'risk') {
    if (value >= 20 && value <= 70) return { label: t('dashboard.health.ratings.good'), color: '#18a058' }
    if (value < 20) return { label: t('dashboard.health.ratings.okay'), color: '#8c8fa8' } // Conservative is okay
    if (value <= 90) return { label: t('dashboard.health.ratings.to_improve'), color: '#f0a020' } // Aggressive
    return { label: t('dashboard.health.ratings.bad'), color: '#d03050' } // High Risk
  }
  
  return { label: '—', color: '#8c8fa8' }
}

onMounted(loadDashboard)
watch([accountRefreshVersion, rangeMonths], loadDashboard)
</script>

<template>
  <div class="dashboard-page">
    <div v-if="preferences.demo_mode === 'true'" class="demo-banner">
      <NAlert type="info" :show-icon="false" class="demo-alert">
         <div class="demo-banner-content">
           <span style="color: #0c4a6e"><strong>{{ $t('dashboard.demo_mode_alert').split(':')[0] }}:</strong> {{ $t('dashboard.demo_mode_alert').split(':')[1] }}</span>
           <NButton type="primary" size="small" :loading="wiping" @click="handleClearDemoData">
             {{ $t('dashboard.clear_demo_btn') }}
           </NButton>
         </div>
      </NAlert>
    </div>

    <NAlert v-if="error" type="error" :title="error" style="margin-bottom: 24px" />

    <div v-if="loading" class="loading-state">{{ $t('dashboard.loading_metrics') }}</div>

    <div v-else-if="data" class="dashboard-content">
      <NGrid :cols="3" :x-gap="24" :y-gap="24" class="kpi-grid">
        <NGridItem>
          <KpiCard :card="data.kpis.totalAssets" />
        </NGridItem>
        <NGridItem>
          <KpiCard :card="data.kpis.totalLiabilities" />
        </NGridItem>
        <NGridItem>
          <KpiCard :card="data.kpis.netWorth" />
        </NGridItem>
      </NGrid>

      <NGrid :cols="3" :x-gap="24" :y-gap="24" style="margin-top: 32px" responsive="screen" :collapsed-cols="1">
        <NGridItem :span="2">
          <div class="chart-section">
            <div class="chart-header-row">
              <div class="title-area" style="display: flex; align-items: center; gap: 12px">
                <h3 class="section-title">{{ $t('dashboard.net_worth_history') }}</h3>
                <NButton 
                  circle 
                  size="tiny" 
                  quaternary 
                  :loading="refreshing" 
                  :title="$t('dashboard.refresh_history_tooltip')"
                  @click="handleRefreshHistory"
                >
                  <template #icon>
                    <NIcon><RefreshOutline /></NIcon>
                  </template>
                </NButton>
              </div>
              <NRadioGroup v-model:value="rangeMonths" size="small">
                <NRadioButton :value="1">{{ $t('dashboard.ranges.1m') }}</NRadioButton>
                <NRadioButton :value="3" :disabled="!isPro">
                  <NSpace :size="4" align="center">
                    {{ $t('dashboard.ranges.3m') }} <NIcon v-if="!isPro" size="10" color="#8c8fa8"><LockClosedOutline /></NIcon>
                  </NSpace>
                </NRadioButton>
                <NRadioButton :value="6" :disabled="!isPro">
                  <NSpace :size="4" align="center">
                    {{ $t('dashboard.ranges.6m') }} <NIcon v-if="!isPro" size="10" color="#8c8fa8"><LockClosedOutline /></NIcon>
                  </NSpace>
                </NRadioButton>
                <NRadioButton :value="12" :disabled="!isPro">
                  <NSpace :size="4" align="center">
                    {{ $t('dashboard.ranges.1y') }} <NIcon v-if="!isPro" size="10" color="#8c8fa8"><LockClosedOutline /></NIcon>
                  </NSpace>
                </NRadioButton>
                <NRadioButton value="all" :disabled="!isPro">
                  <NSpace :size="4" align="center">
                    {{ $t('dashboard.ranges.all') }} <NIcon v-if="!isPro" size="10" color="#8c8fa8"><LockClosedOutline /></NIcon>
                  </NSpace>
                </NRadioButton>
              </NRadioGroup>
            </div>
            <NetWorthChart :data="data.netWorthHistory" />
          </div>

          <!-- Recent Transactions Widget -->
          <div class="data-section" style="margin-top: 32px">
             <div class="section-header">
                <h3 class="section-title">{{ $t('dashboard.recent_transactions') }}</h3>
                <NButton size="tiny" quaternary type="primary" @click="navigateToTransactions('')">
                   {{ $t('dashboard.view_all') }}
                </NButton>
             </div>
             <NCard size="small" class="recent-txns-card">
                <NDataTable 
                  :columns="recentColumns" 
                  :data="data.recentTransactions" 
                  :bordered="false"
                  size="small"
                  :max-height="300"
                />
             </NCard>
          </div>

          <div class="snapshot-section" style="margin-top: 32px">
            <NetWorthSnapshotPanel @changed="loadDashboard" />
          </div>
        </NGridItem>

        <NGridItem :span="1">
          <div style="display: flex; flex-direction: column; gap: 24px">
            <UpcomingBills />
            
            <!-- Financial Health Ratios -->
            <div class="health-section">
               <h3 class="section-title" style="margin-bottom: 12px">{{ $t('dashboard.health.title') }}</h3>
               <NCard size="small" class="health-card">
                  <NGrid :cols="2" :x-gap="12" :y-gap="12">
                     <NGridItem>
                        <div class="ratio-item">
                           <div class="ratio-label">
                              <NSpace :size="4" align="center">
                                 {{ $t('dashboard.health.liquidity') }}
                                 <NTooltip trigger="hover">
                                    <template #trigger><NIcon size="14" color="#8c8fa8"><InformationCircleOutline /></NIcon></template>
                                    {{ $t('dashboard.health.liquidity_desc') }}
                                 </NTooltip>
                              </NSpace>
                           </div>
                           <div class="ratio-value-row">
                              <NIcon size="18" :color="getRatioRating('liquidity', data.ratios.liquidityMonths).color" style="margin-right: 8px">
                                 <WaterOutline />
                              </NIcon>
                              <span class="ratio-value" :style="{ color: getRatioRating('liquidity', data.ratios.liquidityMonths).color }">
                                 {{ data.ratios.liquidityMonths !== null ? $t('dashboard.health.liquidity_value', { count: data.ratios.liquidityMonths }) : '—' }}
                              </span>
                           </div>
                           <div class="ratio-rating" :style="{ color: getRatioRating('liquidity', data.ratios.liquidityMonths).color }">
                              {{ getRatioRating('liquidity', data.ratios.liquidityMonths).label }}
                           </div>
                        </div>
                     </NGridItem>
                     <NGridItem>
                        <div class="ratio-item">
                           <div class="ratio-label">
                              <NSpace :size="4" align="center">
                                 {{ $t('dashboard.health.savings') }}
                                 <NTooltip trigger="hover">
                                    <template #trigger><NIcon size="14" color="#8c8fa8"><InformationCircleOutline /></NIcon></template>
                                    {{ $t('dashboard.health.savings_desc') }}
                                 </NTooltip>
                              </NSpace>
                           </div>
                           <div class="ratio-value-row">
                              <NIcon size="18" :color="getRatioRating('savings', data.ratios.savingsRate).color" style="margin-right: 8px">
                                 <LeafOutline />
                              </NIcon>
                              <span class="ratio-value" :style="{ color: getRatioRating('savings', data.ratios.savingsRate).color }">
                                 {{ data.ratios.savingsRate !== null ? $t('dashboard.health.savings_value', { pct: data.ratios.savingsRate }) : '—' }}
                              </span>
                           </div>
                           <div class="ratio-rating" :style="{ color: getRatioRating('savings', data.ratios.savingsRate).color }">
                              {{ getRatioRating('savings', data.ratios.savingsRate).label }}
                           </div>
                        </div>
                     </NGridItem>
                     <NGridItem>
                        <div class="ratio-item">
                           <div class="ratio-label">
                              <NSpace :size="4" align="center">
                                 {{ $t('dashboard.health.dti') }}
                                 <NTooltip trigger="hover">
                                    <template #trigger><NIcon size="14" color="#8c8fa8"><InformationCircleOutline /></NIcon></template>
                                    {{ $t('dashboard.health.dti_desc') }}
                                 </NTooltip>
                              </NSpace>
                           </div>
                           <div class="ratio-value-row">
                              <NIcon size="18" :color="getRatioRating('dti', data.ratios.dtiPercentage).color" style="margin-right: 8px">
                                 <SpeedometerOutline />
                              </NIcon>
                              <span class="ratio-value" :style="{ color: getRatioRating('dti', data.ratios.dtiPercentage).color }">
                                 {{ data.ratios.dtiPercentage !== null ? $t('dashboard.health.dti_value', { pct: data.ratios.dtiPercentage }) : '—' }}
                              </span>
                           </div>
                           <div class="ratio-rating" :style="{ color: getRatioRating('dti', data.ratios.dtiPercentage).color }">
                              {{ getRatioRating('dti', data.ratios.dtiPercentage).label }}
                           </div>
                        </div>
                     </NGridItem>
                     <NGridItem>
                        <div class="ratio-item">
                           <div class="ratio-label">
                              <NSpace :size="4" align="center">
                                 {{ $t('dashboard.health.risk') }}
                                 <NTooltip trigger="hover">
                                    <template #trigger><NIcon size="14" color="#8c8fa8"><InformationCircleOutline /></NIcon></template>
                                    {{ $t('dashboard.health.risk_desc') }}
                                 </NTooltip>
                              </NSpace>
                           </div>
                           <div class="ratio-value-row">
                              <NIcon size="18" :color="getRatioRating('risk', data.ratios.riskRatio).color" style="margin-right: 8px">
                                 <RocketOutline />
                              </NIcon>
                              <span class="ratio-value" :style="{ color: getRatioRating('risk', data.ratios.riskRatio).color }">
                                 {{ data.ratios.riskRatio !== null ? $t('dashboard.health.risk_value', { pct: data.ratios.riskRatio }) : '—' }}
                              </span>
                           </div>
                           <div class="ratio-rating" :style="{ color: getRatioRating('risk', data.ratios.riskRatio).color }">
                              {{ getRatioRating('risk', data.ratios.riskRatio).label }}
                           </div>
                        </div>
                     </NGridItem>
                  </NGrid>
               </NCard>
            </div>

            <AllocationPieChart :data="data.allocation" @select-type="handleAllocationClick" />
            <SpendingPieChart :data="data.spending" @select-category="handleCategoryClick" />

            <!-- Insights Row -->
             <div class="insights-section">
                <h3 class="section-title" style="margin-bottom: 12px">{{ $t('dashboard.ai_insights') }}</h3>
                <div v-for="insight in data.insights" :key="insight.id" class="insight-item">
                   <NAlert :type="insight.severity" :show-icon="false" size="small">
                      {{ renderInsight(insight.message) }}
                   </NAlert>
                </div>
             </div>
          </div>
        </NGridItem>
      </NGrid>
    </div>

    <!-- Modals -->
    <NModal v-model:show="showDetailModal" preset="card" :title="`${$t('dashboard.spending_breakdown')}: ${selectedCategoryName}`" style="width: 800px; max-width: 95vw">
       <NDataTable 
          :loading="detailLoading"
          :columns="detailColumns"
          :data="detailTransactions"
          :pagination="{ pageSize: 8 }"
          size="small"
       />
    </NModal>
 
    <NModal v-model:show="showEditModal" preset="card" :title="$t('dashboard.edit_transaction')" style="width: 800px; max-width: 95vw">
       <TransactionForm v-if="editingTxn" :editing-transaction="editingTxn" :accounts="accounts" @submit="handleEditSuccess" @cancel="showEditModal = false" />
    </NModal>
 
    <!-- Allocation Breakdown Modal -->
    <NModal v-model:show="showAllocationModal" preset="card" :title="selectedAllocationType ? `${$t('dashboard.allocation_detail')}: ${$t(selectedAllocationType)}` : $t('dashboard.allocation_detail')" style="width: 600px; max-width: 95vw">
       <NDataTable 
          :columns="allocationColumns"
          :data="allocationAccounts"
          size="small"
          :bordered="false"
       />
    </NModal>
  </div>
</template>

<style scoped>
.dashboard-page {
  padding: 24px;
}

.demo-banner {
  margin-bottom: 24px;
}

.demo-alert {
  border: 1px dashed #7dd3fc;
  background-color: #f0f9ff;
  transition: background 0.3s ease, border-color 0.3s ease;
}

:global(.dark) .demo-alert {
  background-color: #0c4a6e22;
  border-color: #0c4a6e;
}

.demo-banner-content {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
}

.kpi-grid {
  margin-top: 8px;
}

.loading-state {
  padding: 40px;
  text-align: center;
  color: #8c8fa8;
}

:global(.dark) .loading-state {
  color: #71717a;
}

.chart-header-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.section-header {
   display: flex;
   justify-content: space-between;
   align-items: center;
   margin-bottom: 12px;
}

.section-title {
  font-size: 0.85rem;
  font-weight: 700;
  color: #1a1a2e;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin: 0;
  transition: color 0.3s ease;
}

:global(.dark) .section-title {
  color: #ffffff;
}

.recent-txns-card {
   border-radius: 16px;
   box-shadow: 0 1px 3px rgba(0,0,0,0.05);
   transition: background 0.3s ease, border-color 0.3s ease;
}

:global(.dark) .recent-txns-card {
  background: #18181c;
  border-color: #2d2d30;
}

.insight-item {
   margin-bottom: 8px;
}

.insight-item :deep(.n-alert) {
   border-radius: 10px;
}

.health-card {
   border-radius: 16px;
   box-shadow: 0 1px 3px rgba(0,0,0,0.05);
   transition: background 0.3s ease, border-color 0.3s ease;
}

:global(.dark) .health-card {
  background: #18181c;
  border-color: #2d2d30;
}

.ratio-item {
   padding: 4px 0;
}

.ratio-label {
   font-size: 0.65rem;
   font-weight: 700;
   text-transform: uppercase;
   letter-spacing: 0.05em;
   color: #8c8fa8;
   margin-bottom: 8px;
}

.ratio-value-row {
   display: flex;
   align-items: center;
}

.ratio-value {
   font-size: 1.1rem;
   font-weight: 800;
}

.ratio-rating {
   font-size: 0.7rem;
   font-weight: 600;
   margin-top: 2px;
}
</style>
