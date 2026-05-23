<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, computed, onMounted } from 'vue'
import { NDatePicker, NSelect, NButton, NSpin, NAlert, NIcon } from 'naive-ui'
import { ArrowUpOutline, ArrowDownOutline, RemoveOutline, StorefrontOutline } from '@vicons/ionicons5'
import { getTopMerchants, type MerchantStats } from '@/services/topMerchantsService'
import { createAccountsRepo, type Account } from '@/modules/accounts/accountsRepo'
import { useFormatting } from '@/services/formattingService'
import { usePreferences } from '@/composables/usePreferences'

const { t } = useI18n()
const { formatCurrency } = useFormatting()
const { isDark } = usePreferences()

// ── State ──────────────────────────────────────────────────────────────────

const loading = ref(false)
const error = ref<string | null>(null)
const accounts = ref<Account[]>([])
const accountId = ref<string | undefined>(undefined)

// Default to "Last 30 Days"
const now = new Date()
const defaultTo = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59)
const defaultFrom = new Date(defaultTo)
defaultFrom.setDate(defaultTo.getDate() - 29)

const fromTs = ref<number | null>(defaultFrom.getTime())
const toTs = ref<number | null>(defaultTo.getTime())

const limit = ref(15)

const merchants = ref<MerchantStats[]>([])

const accountOptions = computed(() => [
  { label: t('transactions.filters.all_accounts'), value: '' },
  ...accounts.value.map(a => ({ label: a.name, value: a.id })),
])

const limitOptions = computed(() => [
  { label: t('reports.merchants.top_n', { n: 10 }), value: 10 },
  { label: t('reports.merchants.top_n', { n: 15 }), value: 15 },
  { label: t('reports.merchants.top_n', { n: 20 }), value: 20 },
  { label: t('reports.merchants.top_n', { n: 50 }), value: 50 },
])

// ── Data fetching ────────────────────────────────────────────────────────────

async function loadAccounts() {
  const repo = createAccountsRepo()
  accounts.value = await repo.list(false)
}

async function runReport() {
  if (!fromTs.value || !toTs.value) return
  
  loading.value = true
  error.value = null
  try {
    const fromDate = new Date(fromTs.value).toISOString().split('T')[0]
    const toDate = new Date(toTs.value).toISOString().split('T')[0]

    merchants.value = await getTopMerchants(fromDate, toDate, accountId.value || undefined, limit.value)
  } catch (e: any) {
    error.value = e.message || String(e)
  } finally {
    loading.value = false
  }
}

onMounted(async () => {
  await loadAccounts()
  await runReport()
})

// ── Sparkline Helper ─────────────────────────────────────────────────────────

function generateSparklineUrl(history: { date: string; amount: number }[], width: number = 100, height: number = 30) {
  if (history.length === 0) return ''
  
  // Aggregate history by date to avoid multiple points on same day
  const dailyMap = new Map<string, number>()
  for (const h of history) {
    dailyMap.set(h.date, (dailyMap.get(h.date) || 0) + h.amount)
  }
  
  // Sort dates
  const sortedDates = Array.from(dailyMap.keys()).sort()
  const dataPoints = sortedDates.map(date => dailyMap.get(date)!)
  
  if (dataPoints.length === 1) {
    // Just a straight line in the middle
    return `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${width} ${height}'%3E%3Cpath d='M 0 ${height/2} L ${width} ${height/2}' fill='none' stroke='%23a855f7' stroke-width='2' stroke-linecap='round' /%3E%3C/svg%3E`
  }

  const maxAmt = Math.max(...dataPoints)
  const minAmt = 0 // Anchor at 0 makes visual sense for spend
  const range = maxAmt - minAmt || 1

  const padding = 2
  const innerHeight = height - padding * 2

  let d = ''
  for (let i = 0; i < dataPoints.length; i++) {
    const amt = dataPoints[i]
    // X is spaced evenly across width
    const x = (i / (dataPoints.length - 1)) * width
    // Y is inverted (0 is top in SVG)
    const y = padding + innerHeight - ((amt - minAmt) / range) * innerHeight
    
    if (i === 0) d += `M ${x.toFixed(1)} ${y.toFixed(1)} `
    else d += `L ${x.toFixed(1)} ${y.toFixed(1)} `
  }

  // Create an encoded SVG data URI
  const strokeColor = isDark.value ? '%23c084fc' : '%23a855f7' // Brighter purple for dark mode
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${width} ${height}'><path d='${d}' fill='none' stroke='${strokeColor}' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'/></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

function getTrendColor(trendPct: number) {
  if (trendPct > 5) return '#ef4444' // Bad (increased spend)
  if (trendPct < -5) return '#10b981' // Good (decreased spend)
  return '#9ca3af' // Neutral
}

function getTrendIcon(trendPct: number) {
  if (trendPct > 5) return ArrowUpOutline
  if (trendPct < -5) return ArrowDownOutline
  return RemoveOutline
}
</script>

<template>
  <div class="top-merchants-page" :class="{ 'dark': isDark }">
    <!-- Header + filter bar -->
    <div class="page-header" :class="{ 'dark': isDark }">
      <h1 class="page-title" :class="{ 'dark': isDark }">🏪 {{ $t('reports.merchants.title') }}</h1>
      <div class="filter-bar">
        <NDatePicker
          v-model:value="fromTs"
          type="date"
          size="small"
          :placeholder="$t('common.from_date')"
          style="width: 140px"
          clearable
        />
        <span class="filter-to">{{ $t('common.to_date').toLowerCase() }}</span>
        <NDatePicker
          v-model:value="toTs"
          type="date"
          size="small"
          :placeholder="$t('common.to_date')"
          style="width: 140px"
          clearable
        />
        <NSelect
          v-model:value="accountId"
          :options="accountOptions"
          size="small"
          style="width: 160px"
          :placeholder="$t('transactions.filters.all_accounts')"
          clearable
        />
        <NSelect
          v-model:value="limit"
          :options="limitOptions"
          size="small"
          style="width: 100px"
        />
        <NButton type="primary" size="small" :loading="loading" @click="runReport">
          {{ $t('reports.merchants.run') }}
        </NButton>
      </div>
    </div>

    <NAlert v-if="error" type="error" :title="error" style="margin: 12px 20px 0" />

    <NSpin :show="loading">
      <div class="content">
        <!-- Main Panel -->
        <div class="panel" :class="{ 'dark': isDark }">
          <div class="panel-header">
            <div class="panel-title" :class="{ 'dark': isDark }">{{ $t('reports.merchants.panel_title') }}</div>
            <div class="panel-subtitle">{{ $t('reports.merchants.panel_subtitle') }}</div>
          </div>

          <div v-if="merchants.length === 0 && !loading" class="empty-state">
            <NIcon size="48" color="#d1d5db"><StorefrontOutline /></NIcon>
            <div class="empty-text">{{ $t('reports.merchants.no_data') }}</div>
          </div>

          <table v-else class="merchants-table" :class="{ 'dark': isDark }">
            <thead>
              <tr>
                <th class="rank-col">{{ $t('reports.merchants.table.rank') }}</th>
                <th class="name-col">{{ $t('reports.merchants.table.name') }}</th>
                <th class="spend-col right">{{ $t('reports.merchants.table.spend') }}</th>
                <th class="trend-col right">{{ $t('reports.merchants.table.trend') }}</th>
                <th class="sparkline-col">{{ $t('reports.merchants.table.activity') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(merchant, i) in merchants" :key="merchant.merchantName">
                <td class="rank-col mono">{{ i + 1 }}</td>
                <td class="name-col" :class="{ 'dark': isDark }">{{ merchant.merchantName }}</td>
                <td class="spend-col right mono bold" :class="{ 'dark': isDark }">{{ formatCurrency(merchant.currentSpend) }}</td>
                <td class="trend-col right mono">
                   <div class="trend-wrapper" :style="{ color: getTrendColor(merchant.trendPct) }">
                     <NIcon :component="getTrendIcon(merchant.trendPct)" />
                     <span>{{ Math.abs(merchant.trendPct).toFixed(1) }}%</span>
                   </div>
                   <div class="prev-spend">{{ $t('reports.merchants.prev_label', { amt: formatCurrency(merchant.previousSpend) }) }}</div>
                </td>
                <td class="sparkline-col">
                  <img 
                    v-if="merchant.history.length > 0" 
                    :src="generateSparklineUrl(merchant.history)" 
                    class="sparkline-img" 
                    :alt="$t('reports.merchants.table.activity')" 
                  />
                  <span v-else class="no-data-spark">{{ $t('reports.merchants.no_history') }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </NSpin>
  </div>
</template>

<style scoped>
.top-merchants-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow-y: auto;
  background: #f8f8fc;
  transition: background 0.3s ease;
}

.top-merchants-page.dark {
  background: #101014;
}

.page-header {
  padding: 14px 20px;
  border-bottom: 1px solid #efeff5;
  background: #fff;
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  flex-shrink: 0;
  transition: background 0.3s ease, border-color 0.3s ease;
}

.page-header.dark {
  background: #18181c;
  border-color: #2d2d30;
}

.page-title {
  margin: 0;
  font-size: 1.15rem;
  font-weight: 800;
  color: #1a1a2e;
  white-space: nowrap;
  transition: color 0.3s ease;
}

.page-title.dark {
  color: #f8f8f8;
}

.filter-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.filter-to {
  font-size: 0.8rem;
  color: #9ca3af;
  margin: 0 4px;
}

.content {
  padding: 20px;
  display: flex;
  flex-direction: column;
}

.panel {
  background: #fff;
  border: 1px solid #e8e8ee;
  border-radius: 16px;
  padding: 24px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.05);
  transition: background 0.3s ease, border-color 0.3s ease;
}

.panel.dark {
  background: #18181c;
  border-color: #2d2d30;
}

.panel-header {
  margin-bottom: 20px;
}

.panel-title {
  font-size: 1.05rem;
  font-weight: 700;
  color: #1a1a2e;
  transition: color 0.3s ease;
}

.panel-title.dark {
  color: #f8f8f8;
}

.panel-subtitle {
  font-size: 0.8rem;
  color: #8c8fa8;
  margin-top: 4px;
}

/* Table */
.merchants-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.9rem;
}

.merchants-table thead th {
  text-align: left;
  font-size: 0.75rem;
  font-weight: 600;
  color: #8c8fa8;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 0 12px 12px;
  border-bottom: 1px solid #efeff5;
  transition: border-color 0.3s ease;
}

.merchants-table.dark thead th {
  border-bottom-color: #2d2d30;
}

.merchants-table tbody td {
  padding: 14px 12px;
  border-bottom: 1px solid #f9f9fb;
  color: #1a1a2e;
  vertical-align: middle;
  transition: background 0.2s ease, border-color 0.3s ease, color 0.3s ease;
}

.merchants-table.dark tbody td {
  border-bottom-color: #252529;
  color: #f1f5f9;
}

.merchants-table tbody tr:hover td {
  background-color: #fafafc;
}

.merchants-table.dark tbody tr:hover td {
  background-color: #252529;
}

.merchants-table tbody tr:last-child td {
  border-bottom: none;
}

.rank-col { width: 40px; color: #9ca3af !important; font-weight: 600; }
.name-col { font-weight: 600; max-width: 250px; text-overflow: ellipsis; overflow: hidden; white-space: nowrap; }
.name-col.dark { color: #f1f5f9; }
.spend-col { width: 140px; }
.spend-col.dark { color: #f1f5f9; }
.trend-col { width: 140px; }
.sparkline-col { width: 120px; padding-right: 0 !important; }

.right { text-align: right !important; }
.mono { font-variant-numeric: tabular-nums; }
.bold { font-weight: 700; }

.trend-wrapper {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  font-weight: 600;
  font-size: 0.85rem;
}

.prev-spend {
  font-size: 0.7rem;
  color: #9ca3af;
  margin-top: 2px;
}

.sparkline-img {
  width: 100px;
  height: 30px;
  display: block;
  opacity: 0.9;
}

.no-data-spark {
  font-size: 0.75rem;
  color: #d1d5db;
  font-style: italic;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 60px 0;
  gap: 12px;
}

.empty-text {
  color: #9ca3af;
  font-size: 0.9rem;
}
</style>
