<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { NSelect, NButton, NSpin, NAlert } from 'naive-ui'
import * as echarts from 'echarts/core'
import { HeatmapChart } from 'echarts/charts'
import { CalendarComponent, TooltipComponent, VisualMapComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { useDb } from '@/composables/useDb'
import { useFormatting } from '@/services/formattingService'
import { usePreferences } from '@/composables/usePreferences'
import { createAccountsRepo, type Account } from '@/modules/accounts/accountsRepo'

echarts.use([HeatmapChart, CalendarComponent, TooltipComponent, VisualMapComponent, CanvasRenderer])

const { t, locale } = useI18n()
const { formatCurrency } = useFormatting()
const { isDark } = usePreferences()
const db = useDb()

// ── State ──────────────────────────────────────────────────────────────────

const loading = ref(false)
const error = ref<string | null>(null)
const accounts = ref<Account[]>([])
const accountId = ref<string | undefined>(undefined)
const year = ref(new Date().getFullYear())

const chartEl = ref<HTMLDivElement | null>(null)
let chart: echarts.ECharts | null = null
let rafId = 0

interface DaySpend {
  date: string   // YYYY-MM-DD
  total: number
}
const dayData = ref<DaySpend[]>([])

// Precompute summary stats
const totalSpend = ref(0)
const avgDaily = ref(0)
const maxDay = ref<DaySpend | null>(null)
const activeDays = ref(0)

const yearOptions = computed(() => {
  const current = new Date().getFullYear()
  return Array.from({ length: 5 }, (_, i) => ({ label: String(current - i), value: current - i }))
})

const accountOptions = computed(() => [
  { label: t('transactions.filters.all_accounts'), value: '' },
  ...accounts.value.map(a => ({ label: a.name, value: a.id })),
])

// ── Data fetching ────────────────────────────────────────────────────────────

async function loadAccounts() {
  const repo = createAccountsRepo()
  accounts.value = await repo.list(false)
}

async function runReport() {
  loading.value = true
  error.value = null
  try {
    const from = `${year.value}-01-01`
    const to = `${year.value}-12-31`

    let sql = `
      SELECT occurred_on as date,
             printf('%.2f', SUM(ABS(CAST(amount AS REAL)))) as total
      FROM transactions
      WHERE type = 'expense'
        AND status != 'void'
        AND occurred_on >= ?
        AND occurred_on <= ?
    `
    const params: any[] = [from, to]

    if (accountId.value) {
      sql += ` AND account_id = ?`
      params.push(accountId.value)
    }

    sql += ` GROUP BY occurred_on ORDER BY occurred_on ASC`

    const rows = await db.select<{ date: string; total: string }>(sql, params) || []
    dayData.value = rows.map(r => ({ date: r.date, total: parseFloat(r.total) }))

    // Statistics
    const values = dayData.value.map(d => d.total)
    totalSpend.value = values.reduce((s, v) => s + v, 0)
    activeDays.value = values.filter(v => v > 0).length
    avgDaily.value = activeDays.value > 0 ? totalSpend.value / activeDays.value : 0
    maxDay.value = dayData.value.reduce((best, d) => (!best || d.total > best.total) ? d : best, null as DaySpend | null)

    drawChart()
  } catch (e: any) {
    error.value = e.message || String(e)
  } finally {
    loading.value = false
  }
}

// ── Chart ────────────────────────────────────────────────────────────────────

function buildOption() {
  const data = dayData.value.map(d => [d.date, d.total])
  const maxVal = dayData.value.reduce((m, d) => Math.max(m, d.total), 0)

  return {
    tooltip: {
      formatter: (params: any) => {
        if (!params.data || params.data[1] === 0) return ''
        return `<div style="font-weight:600;margin-bottom:2px">${params.data[0]}</div>
          <div style="font-size:13px">${formatCurrency(String(params.data[1]))}</div>`
      },
    },
    visualMap: {
      min: 0,
      max: maxVal || 100,
      type: 'continuous',
      orient: 'horizontal',
      left: 'center',
      bottom: 16,
      inRange: {
        color: isDark.value 
          ? ['#052e16', '#14532d', '#166534', '#15803d', '#22c55e'] // Darker green range for dark mode
          : ['#f0fdf4', '#bbf7d0', '#4ade80', '#16a34a', '#14532d'],
      },
      textStyle: { color: isDark.value ? '#a8a8b3' : '#6b7280', fontSize: 11 },
      text: [t('reports.heatmap.visual.high'), t('reports.heatmap.visual.low')],
    },
    calendar: {
      top: 40,
      left: 48,
      right: 16,
      bottom: 60,
      cellSize: ['auto', 18],
      range: String(year.value),
      itemStyle: {
        borderWidth: 2,
        borderColor: isDark.value ? '#18181c' : '#f8f9fa',
        color: isDark.value ? '#27272a' : '#f3f4f6',
      },
      dayLabel: {
        nameMap: t('reports.heatmap.days'),
        color: isDark.value ? '#71717a' : '#9ca3af',
        fontSize: 11,
      },
      monthLabel: {
        color: isDark.value ? '#a8a8b3' : '#374151',
        fontSize: 11,
        fontWeight: 600,
      },
      yearLabel: { show: false },
      splitLine: { show: false },
    },
    series: [{
      type: 'heatmap',
      coordinateSystem: 'calendar',
      data,
      emphasis: {
        itemStyle: {
          shadowBlur: 10,
          shadowColor: 'rgba(0,0,0,0.15)',
        },
      },
    }],
  }
}

function drawChart() {
  if (!chartEl.value) return
  if (!chart) chart = echarts.init(chartEl.value)
  chart.setOption(buildOption(), { notMerge: true })
  chart.resize()
}

const onResize = () => chart?.resize()

onMounted(async () => {
  await loadAccounts()
  await runReport()
  window.addEventListener('resize', onResize)
})

onUnmounted(() => {
  cancelAnimationFrame(rafId)
  window.removeEventListener('resize', onResize)
  chart?.dispose()
  chart = null
})

watch(chartEl, (el) => {
  if (el && dayData.value.length > 0) {
    rafId = requestAnimationFrame(drawChart)
  }
})

// Re-draw when data changes
watch(dayData, () => {
  if (chart) drawChart()
})

watch(() => locale.value, () => {
  if (chart) drawChart()
})

watch(isDark, () => {
  if (chart) drawChart()
})

function formatDate(d: string) {
  const loc = locale.value === 'zh' ? 'zh-CN' : 'en-AU'
  return new Date(d).toLocaleDateString(loc, { weekday: 'short', day: 'numeric', month: 'short' })
}
</script>

<template>
  <div class="heatmap-page">
    <!-- Filter bar -->
    <div class="page-header">
      <h1 class="page-title">🔥 {{ $t('reports.heatmap.title') }}</h1>
      <div class="filter-bar">
        <NSelect
          v-model:value="year"
          :options="yearOptions"
          size="small"
          style="width: 100px"
        />
        <NSelect
          v-model:value="accountId"
          :options="accountOptions"
          size="small"
          style="width: 180px"
          :placeholder="$t('transactions.filters.all_accounts')"
          clearable
        />
        <NButton type="primary" size="small" :loading="loading" @click="runReport">
          {{ $t('reports.heatmap.run') }}
        </NButton>
      </div>
    </div>

    <NAlert v-if="error" type="error" :title="error" style="margin: 12px 20px 0" />

    <NSpin :show="loading">
      <div class="content">
        <!-- KPI row -->
        <div class="stats-row">
          <div class="stat-card">
            <div class="stat-label">{{ $t('reports.heatmap.summary.total_spent') }}</div>
            <div class="stat-value expense">{{ formatCurrency(String(totalSpend)) }}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">{{ $t('reports.heatmap.summary.avg_active') }}</div>
            <div class="stat-value">{{ formatCurrency(String(avgDaily)) }}</div>
          </div>
          <div class="stat-card">
            <div class="stat-label">{{ $t('reports.heatmap.summary.active_days') }}</div>
            <div class="stat-value">{{ activeDays }} <span class="stat-sub">/ 365</span></div>
          </div>
          <div class="stat-card">
            <div class="stat-label">{{ $t('reports.heatmap.summary.highest_day') }}</div>
            <div class="stat-value expense">
              {{ maxDay ? formatCurrency(String(maxDay.total)) : '—' }}
              <span v-if="maxDay" class="stat-sub">{{ formatDate(maxDay.date) }}</span>
            </div>
          </div>
        </div>

        <!-- Heatmap calendar -->
        <div class="chart-card">
          <div class="chart-card-title">{{ $t('reports.heatmap.intensity', { year }) }}</div>
          <div ref="chartEl" class="chart-canvas" />
          <div v-if="dayData.length === 0 && !loading" class="chart-empty">
            {{ $t('reports.heatmap.no_data', { year }) }}
          </div>
        </div>

        <!-- Top 10 spend days table -->
        <div v-if="dayData.length > 0" class="table-card">
          <div class="table-title">{{ $t('reports.heatmap.top_days') }}</div>
          <table class="top-table">
            <thead>
              <tr>
                <th>{{ $t('reports.heatmap.table.rank') }}</th>
                <th>{{ $t('reports.heatmap.table.date') }}</th>
                <th class="right">{{ $t('reports.heatmap.table.amount') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="(row, i) in [...dayData].sort((a, b) => b.total - a.total).slice(0, 10)"
                :key="row.date"
              >
                <td class="rank">{{ i + 1 }}</td>
                <td>{{ formatDate(row.date) }}</td>
                <td class="right expense mono">{{ formatCurrency(String(row.total)) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </NSpin>
  </div>
</template>

<style scoped>
.heatmap-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow-y: auto;
  background: #f8f8fc;
  transition: background 0.3s ease;
}

:global(.dark) .heatmap-page {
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

:global(.dark) .page-header {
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

:global(.dark) .page-title {
  color: #e2e2e9;
}

.filter-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.content {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* Stats row */
.stats-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}

.stat-card {
  background: #fff;
  border: 1px solid #e8e8ee;
  border-radius: 12px;
  padding: 16px 20px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.05);
  transition: background 0.3s ease, border-color 0.3s ease;
}

:global(.dark) .stat-card {
  background: #18181c;
  border-color: #2d2d30;
}

.stat-label {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #8c8fa8;
  margin-bottom: 6px;
}

.stat-value {
  font-size: 1.35rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: #1a1a2e;
  display: flex;
  align-items: baseline;
  gap: 6px;
  transition: color 0.3s ease;
}

:global(.dark) .stat-value {
  color: #f8f8f8;
}

.stat-sub {
  font-size: 0.75rem;
  font-weight: 500;
  color: #8c8fa8;
}

.expense { color: #d03050; }

/* Chart card */
.chart-card {
  background: #fff;
  border: 1px solid #e8e8ee;
  border-radius: 16px;
  padding: 20px 24px 12px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.05);
  transition: background 0.3s ease, border-color 0.3s ease;
}

:global(.dark) .chart-card {
  background: #18181c;
  border-color: #2d2d30;
}

.chart-card-title {
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #8c8fa8;
  margin-bottom: 12px;
}

.chart-canvas {
  width: 100%;
  height: 220px;
}

.chart-empty {
  height: 120px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.85rem;
  color: #9ca3af;
  font-style: italic;
}

/* Top days table */
.table-card {
  background: #fff;
  border: 1px solid #e8e8ee;
  border-radius: 16px;
  padding: 20px 24px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.05);
  transition: background 0.3s ease, border-color 0.3s ease;
}

:global(.dark) .table-card {
  background: #18181c;
  border-color: #2d2d30;
}

.table-title {
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #8c8fa8;
  margin-bottom: 14px;
}

.top-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.85rem;
}

.top-table thead th {
  text-align: left;
  font-size: 0.72rem;
  font-weight: 600;
  color: #8c8fa8;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 0 8px 8px;
  border-bottom: 1px solid #f3f4f6;
  transition: border-color 0.3s ease;
}

:global(.dark) .top-table thead th {
  border-bottom-color: #2d2d30;
}

.top-table tbody td {
  padding: 9px 8px;
  border-bottom: 1px solid #f9f9fb;
  color: #374151;
  transition: color 0.3s ease, border-color 0.3s ease;
}

:global(.dark) .top-table tbody td {
  color: #e2e2e9;
  border-bottom-color: #252529;
}

.top-table tbody tr:last-child td {
  border-bottom: none;
}

.rank {
  color: #9ca3af;
  font-weight: 700;
  font-size: 0.78rem;
  width: 28px;
}

.right { text-align: right; }
.mono { font-variant-numeric: tabular-nums; }

@media (max-width: 900px) {
  .stats-row { grid-template-columns: 1fr 1fr; }
}
</style>
