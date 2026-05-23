<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, onMounted, onUnmounted, computed, watch } from 'vue'
import { NDatePicker, NSelect, NButton, NAlert, NSpin, NSpace } from 'naive-ui'
import { generateCashFlowData, type CashFlowData } from '@/services/cashFlowService'
import { createAccountsRepo, type Account } from '@/modules/accounts/accountsRepo'
import { useFormatting } from '@/services/formattingService'
import { usePreferences } from '@/composables/usePreferences'
import CashFlowSankey from './CashFlowSankey.vue'

const { t } = useI18n()
const { formatCurrency } = useFormatting()
const { isDark } = usePreferences()


// ── Filters & State ──────────────────────────────────────────────────────────

const period = ref<'30d' | '90d' | '365d' | 'ytd' | 'custom'>('ytd')
const fromTs = ref<number | null>(null)
const toTs = ref<number | null>(Date.now())
const accountId = ref<string | null>(null)

const accounts = ref<Account[]>([])
const accountOptions = computed(() => [
  { label: t('transactions.filters.all_accounts'), value: '' },
  ...accounts.value.map(a => ({ label: a.name, value: a.id }))
])

const data = ref<CashFlowData | null>(null)
const loading = ref(false)
const error = ref<string | null>(null)
let isUnmounted = false

// ── Timeframe Logic ──────────────────────────────────────────────────────────

function setPeriod(p: typeof period.value) {
  const now = new Date()
  const end = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59)
  let start = new Date()

  if (p === '30d') {
    start.setDate(now.getDate() - 30)
  } else if (p === '90d') {
    start.setDate(now.getDate() - 90)
  } else if (p === '365d') {
    start.setDate(now.getDate() - 365)
  } else if (p === 'ytd') {
    start = new Date(now.getFullYear(), 0, 1)
  }

  fromTs.value = start.getTime()
  toTs.value = end.getTime()
}

// ── Data Fetching ────────────────────────────────────────────────────────────

async function loadData() {
  if (!fromTs.value || !toTs.value) return

  loading.value = true
  error.value = null
  try {
    const fromDate = new Date(fromTs.value).toISOString().split('T')[0]
    const toDate = new Date(toTs.value).toISOString().split('T')[0]

    data.value = await generateCashFlowData({
      fromDate,
      toDate,
      accountId: accountId.value || undefined
    })
  } catch (e: any) {
    error.value = e.message || String(e)
  } finally {
    if (isUnmounted) return
    loading.value = false
  }
}

onUnmounted(() => {
  isUnmounted = true
})

onMounted(async () => {
  const repo = createAccountsRepo()
  accounts.value = await repo.list(false)
  setPeriod('ytd')
  await loadData()
})

watch([period, accountId], () => {
  if (period.value !== 'custom') {
    setPeriod(period.value)
    loadData()
  }
})

const inflows = computed(() => {
  if (!data.value) return []
  return data.value.links
    .filter(l => l.target === 'Cash Flow')
    .map(l => ({ name: l.source.replace(' [IN]', ''), value: l.value }))
    .sort((a, b) => b.value - a.value)
})

const outflows = computed(() => {
  if (!data.value) return []
  return data.value.links
    .filter(l => l.source === 'Cash Flow' && l.target !== 'Surplus [OUT]')
    .map(l => ({ name: l.target.replace(' [OUT]', ''), value: l.value }))
    .sort((a, b) => b.value - a.value)
})

const surplusItem = computed(() => {
  if (!data.value || data.value.summary.surplus <= 0) return null
  return { name: t('reports.cash_flow.breakdown.surplus'), value: data.value.summary.surplus }
})
</script>

<template>
  <div class="cash-flow-page" :class="{ 'dark': isDark }">
    <div class="page-header" :class="{ 'dark': isDark }">
      <div class="header-left">
        <h1 class="page-title" :class="{ 'dark': isDark }">🌊 {{ $t('reports.cash_flow.title') }}</h1>
      </div>

      <div class="filter-bar">
        <NSpace size="small">
          <NSelect
            v-model:value="period"
            size="small"
            style="width: 140px"
            :options="[
              { label: $t('reports.cash_flow.periods.30d'), value: '30d' },
              { label: $t('reports.cash_flow.periods.90d'), value: '90d' },
              { label: $t('reports.cash_flow.periods.365d'), value: '365d' },
              { label: $t('reports.cash_flow.periods.ytd'), value: 'ytd' },
              { label: $t('reports.cash_flow.periods.custom'), value: 'custom' },
            ]"
          />
          <NDatePicker
            v-if="period === 'custom'"
            v-model:value="fromTs"
            type="date"
            size="small"
            :placeholder="$t('common.from_date')"
            style="width: 140px"
            @update:value="loadData"
          />
          <NDatePicker
            v-if="period === 'custom'"
            v-model:value="toTs"
            type="date"
            size="small"
            :placeholder="$t('common.to_date')"
            style="width: 140px"
            @update:value="loadData"
          />
          <NSelect
            v-model:value="accountId"
            :options="accountOptions"
            size="small"
            style="width: 160px"
            :placeholder="$t('transactions.filters.all_accounts')"
            clearable
          />
          <NButton type="primary" size="small" :loading="loading" @click="loadData">
            {{ $t('reports.cash_flow.refresh') }}
          </NButton>
        </NSpace>
      </div>
    </div>

    <div class="page-content">
      <NAlert v-if="error" type="error" :title="error" style="margin-bottom: 20px" closable />

      <NSpin :show="loading">
        <div v-if="data" class="report-content">
            <!-- Summary Bar -->
            <div class="summary-cards">
              <div class="stat-card inflow" :class="{ 'dark': isDark }">
                <span class="stat-label">{{ $t('reports.cash_flow.summary.total_inflow') }}</span>
                <span class="stat-value" :class="{ 'dark': isDark }">{{ formatCurrency(data.summary.totalInflow) }}</span>
              </div>
              <div class="stat-card outflow" :class="{ 'dark': isDark }">
                <span class="stat-label">{{ $t('reports.cash_flow.summary.total_outflow') }}</span>
                <span class="stat-value" :class="{ 'dark': isDark }">{{ formatCurrency(data.summary.totalOutflow) }}</span>
              </div>
              <div class="stat-card surplus" :class="{ 'negative': data.summary.surplus < 0, 'dark': isDark }">
                <span class="stat-label">{{ $t('reports.cash_flow.summary.surplus_deficit') }}</span>
                <span class="stat-value" :class="{ 'dark': isDark }">{{ data.summary.surplus >= 0 ? '+' : '' }}{{ formatCurrency(data.summary.surplus) }}</span>
              </div>
            </div>

            <!-- Main Sankey -->
            <div class="chart-panel" :class="{ 'dark': isDark }">
              <CashFlowSankey :data="data" />
            </div>

            <!-- Breakdown Lists -->
            <div class="breakdown-section">
              <div class="breakdown-column" :class="{ 'dark': isDark }">
                <div class="column-header" :class="{ 'dark': isDark }">
                  <span class="icon">📥</span>
                  <h3>{{ $t('reports.cash_flow.breakdown.inflow') }}</h3>
                </div>
                <div class="list-container">
                  <div v-for="item in inflows" :key="item.name" class="list-item" :class="{ 'dark': isDark }">
                    <span class="item-name" :class="{ 'dark': isDark }">{{ item.name }}</span>
                    <div class="item-right">
                      <span class="item-value" :class="{ 'dark': isDark }">{{ formatCurrency(item.value) }}</span>
                      <span class="item-pct">{{ ((item.value / data.summary.totalInflow) * 100).toFixed(1) }}%</span>
                    </div>
                  </div>
                </div>
              </div>

              <div class="breakdown-column" :class="{ 'dark': isDark }">
                <div class="column-header" :class="{ 'dark': isDark }">
                  <span class="icon">📤</span>
                  <h3>{{ $t('reports.cash_flow.breakdown.outflow') }}</h3>
                </div>
                <div class="list-container">
                  <div v-for="item in outflows" :key="item.name" class="list-item" :class="{ 'dark': isDark }">
                    <span class="item-name" :class="{ 'dark': isDark }">{{ item.name }}</span>
                    <div class="item-right">
                      <span class="item-value" :class="{ 'dark': isDark }">{{ formatCurrency(item.value) }}</span>
                      <span class="item-pct">{{ ((item.value / data.summary.totalOutflow) * 100).toFixed(1) }}%</span>
                    </div>
                  </div>
                  <div v-if="surplusItem" class="list-item surplus-row" :class="{ 'dark': isDark }">
                    <span class="item-name">✨ {{ surplusItem.name }}</span>
                    <div class="item-right">
                      <span class="item-value">{{ formatCurrency(surplusItem.value) }}</span>
                      <span class="item-pct">{{ ((surplusItem.value / data.summary.totalInflow) * 100).toFixed(1) }}%</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
          
          <div v-else-if="!loading" class="empty-state">
            {{ $t('reports.cash_flow.no_data') }}
          </div>
        </NSpin>
    </div>
  </div>
</template>

<style scoped>
.cash-flow-page {
  height: 100%;
  display: flex;
  flex-direction: column;
  transition: background 0.3s ease;
}

.cash-flow-page.dark {
  background: #101014;
}

.page-header {
  padding: 16px 24px;
  background: white;
  border-bottom: 1px solid #efeff5;
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px;
  transition: background 0.3s ease, border-color 0.3s ease;
}

.page-header.dark {
  background: #18181c;
  border-color: #2e2e32;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 12px;
}

.page-title {
  font-size: 1.25rem;
  font-weight: 800;
  margin: 0;
  color: #1a1a2e;
}

.page-title.dark {
  color: #ffffff;
}


.page-content {
  flex: 1;
  padding: 24px;
  overflow-y: auto;
}


.report-container {
  height: 100%;
}

.summary-cards {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 20px;
  margin-bottom: 24px;
}

.stat-card {
  background: white;
  padding: 24px;
  border-radius: 20px;
  border: 1px solid #efeff5;
  display: flex;
  flex-direction: column;
  gap: 6px;
  box-shadow: 0 1px 3px rgba(0,0,0,0.02);
}

.stat-card.dark {
  background: #18181c;
  border-color: #2e2e32;
}

.stat-label {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  color: #94a3b8;
  letter-spacing: 0.05em;
}

.stat-value {
  font-size: 1.5rem;
  font-weight: 800;
  color: #1e293b;
}

.stat-value.dark {
  color: #f8fafc;
}

.inflow .stat-value { color: #10b981; }
.outflow .stat-value { color: #ef4444; }
.surplus .stat-value { color: #6366f1; }
.surplus.negative .stat-value { color: #f97316; }

.chart-panel {
  background: white;
  padding: 24px;
  border-radius: 24px;
  border: 1px solid #efeff5;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
  margin-bottom: 24px;
}

.breakdown-section {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 24px;
  margin-bottom: 40px;
}

.breakdown-column {
  background: white;
  border-radius: 20px;
  border: 1px solid #efeff5;
  overflow: hidden;
}

.breakdown-column.dark {
  background: #18181c;
  border-color: #2e2e32;
}

.column-header {
  padding: 16px 20px;
  background: #f8fafc;
  border-bottom: 1px solid #efeff5;
  display: flex;
  align-items: center;
  gap: 10px;
}

.column-header.dark {
  background: #1c1c20;
  border-color: #2e2e32;
}

.column-header h3 {
  margin: 0;
  font-size: 0.9rem;
  font-weight: 700;
  color: #64748b;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.column-header .icon {
  font-size: 1.2rem;
}

.list-container {
  padding: 8px 0;
}

.list-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 12px 20px;
  border-bottom: 1px solid #f1f5f9;
}

.list-item.dark {
  border-bottom-color: #2e2e32;
}

.list-item:last-child {
  border-bottom: none;
}

.item-name {
  font-weight: 600;
  color: #1e293b;
}

.item-name.dark {
  color: #f1f5f9;
}

.item-right {
  display: flex;
  align-items: baseline;
  gap: 12px;
}

.item-value {
  font-weight: 700;
  color: #1e293b;
}

.item-value.dark {
  color: #f8fafc;
}

.item-pct {
  font-size: 0.75rem;
  font-weight: 600;
  color: #94a3b8;
  min-width: 45px;
  text-align: right;
}

.surplus-row {
  background: #f0fdf4;
}

.surplus-row.dark {
  background: #064e3b33;
}

.surplus-row .item-name {
  color: #10b981;
}

.surplus-row .item-value {
  color: #10b981;
}

.chart-panel.dark {
  background: #18181c;
  border-color: #2e2e32;
}

.empty-state {
  text-align: center;
  padding: 100px 0;
  color: #94a3b8;
  font-style: italic;
}

@media (max-width: 768px) {
  .summary-cards {
    grid-template-columns: 1fr;
  }
}
</style>
