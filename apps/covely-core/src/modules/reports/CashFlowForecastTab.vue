<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { NAlert, NButton, NCheckbox, NSpin, NTag } from 'naive-ui'
import * as echarts from 'echarts/core'
import { LineChart, BarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, MarkLineComponent, MarkAreaComponent, LegendComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { buildCashFlowForecast, type CashFlowForecast } from '@/services/cashFlowForecastService'
import { createAccountsRepo, type Account } from '@/modules/accounts/accountsRepo'
import { useFormatting } from '@/services/formattingService'
import { usePreferences } from '@/composables/usePreferences'

echarts.use([LineChart, BarChart, GridComponent, TooltipComponent, MarkLineComponent, MarkAreaComponent, LegendComponent, CanvasRenderer])

const { t, locale } = useI18n()
const { formatCurrency } = useFormatting()
const { isDark, currency, locale: prefLocale } = usePreferences()

function formatCompact(v: number) {
  return new Intl.NumberFormat(prefLocale.value, {
    style: 'currency',
    currency: currency.value,
    notation: 'compact',
    maximumFractionDigits: 1
  }).format(v)
}

// ── State ──────────────────────────────────────────────────────────────────────

const loading = ref(false)
const error = ref<string | null>(null)
const horizon = ref<30 | 60 | 90>(30)
const result = ref<CashFlowForecast | null>(null)

const accounts = ref<Account[]>([])
const selectedAccountIds = ref<string[]>([])
const allSelected = computed(() =>
  selectedAccountIds.value.length === 0 || selectedAccountIds.value.length === accounts.value.filter(a => ['checking', 'savings', 'cash'].includes(a.type)).length
)

const cashAccounts = computed(() => accounts.value.filter(a => ['checking', 'savings', 'cash'].includes(a.type) && !a.is_archived))

// ── Chart refs ─────────────────────────────────────────────────────────────────

const chartEl = ref<HTMLDivElement | null>(null)
let chart: echarts.ECharts | null = null
let rafId = 0

// ── Helpers ────────────────────────────────────────────────────────────────────

const confidenceColor: Record<string, string> = {
  high: '#10b981',
  medium: '#f59e0b',
  low: '#6b7280',
}

const confidenceLabels = computed(() => ({
  high: t('reports.forecast.confidence.high'),
  medium: t('reports.forecast.confidence.medium'),
  low: t('reports.forecast.confidence.low'),
}))

const frequencyLabels = computed(() => ({
  weekly: t('reports.forecast.frequency.weekly'),
  fortnightly: t('reports.forecast.frequency.fortnightly'),
  monthly: t('reports.forecast.frequency.monthly'),
  quarterly: t('reports.forecast.frequency.quarterly'),
  yearly: t('reports.forecast.frequency.yearly'),
}))

function fmtShortDate(d: string) {
  const loc = locale.value === 'zh' ? 'zh-CN' : 'en-AU'
  return new Date(d).toLocaleDateString(loc, { day: 'numeric', month: 'short' })
}

// ── Load ───────────────────────────────────────────────────────────────────────

async function loadAccounts() {
  const repo = createAccountsRepo()
  accounts.value = await repo.list(false)
}

async function runForecast() {
  loading.value = true
  error.value = null
  try {
    const ids = selectedAccountIds.value.length > 0 ? selectedAccountIds.value : undefined
    result.value = await buildCashFlowForecast(horizon.value, ids)
    drawChart()
  } catch (e: any) {
    error.value = e.message || String(e)
  } finally {
    loading.value = false
  }
}

// ── Chart ──────────────────────────────────────────────────────────────────────

function buildOption() {
  if (!result.value) return {}
  const { forecast } = result.value

  const dates = forecast.map(d => d.date)
  const balances = forecast.map(d => d.projectedBalance)
  const incoming = forecast.map(d => d.incoming)
  const outgoing = forecast.map(d => -d.outgoing)
  const todayStr = new Date().toISOString().split('T')[0]

  const s_projected = t('reports.forecast.chart.projected_balance')
  const s_incoming = t('reports.forecast.chart.incoming')
  const s_outgoing = t('reports.forecast.chart.outgoing')

  return {
    legend: {
      data: [s_projected, s_incoming, s_outgoing],
      top: 4,
      right: 8,
      textStyle: { fontSize: 11, color: '#6b7280' },
      itemWidth: 10,
      itemHeight: 6,
    },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'cross' },
      formatter(params: any[]) {
        const date = params[0]?.axisValue
        return [
          `<div style="font-weight:700;margin-bottom:6px">${fmtShortDate(date)}</div>`,
          ...params.map(p => {
            if (p.value === 0 || p.value === null) return ''
            const col = p.seriesName === s_projected
              ? (p.value < 0 ? '#ef4444' : '#3b82f6')
              : p.seriesName === s_incoming ? '#10b981' : '#ef4444'
            return `<div style="display:flex;justify-content:space-between;gap:16px;font-size:12px">
              <span>${p.marker}${p.seriesName}</span>
              <span style="font-weight:600;color:${col}">${formatCurrency(String(Math.abs(p.value)))}</span>
            </div>`
          }),
        ].join('')
      },
    },
    grid: [
      { top: 48, left: 16, right: 16, bottom: '38%', containLabel: true },
      { top: '65%', left: 16, right: 16, bottom: 32, containLabel: true },
    ],
    xAxis: [
      {
        type: 'category', data: dates, gridIndex: 0,
        axisLabel: { color: isDark.value ? '#6b7280' : '#9ca3af', fontSize: 10, formatter: fmtShortDate },
        axisLine: { lineStyle: { color: isDark.value ? '#374151' : '#e5e7eb' } },
        axisTick: { show: false },
      },
      {
        type: 'category', data: dates, gridIndex: 1,
        axisLabel: { color: isDark.value ? '#6b7280' : '#9ca3af', fontSize: 10, formatter: fmtShortDate },
        axisLine: { lineStyle: { color: isDark.value ? '#374151' : '#e5e7eb' } },
        axisTick: { show: false },
      },
    ],
    yAxis: [
      {
        gridIndex: 0,
        axisLabel: {
          color: isDark.value ? '#6b7280' : '#9ca3af', fontSize: 10,
          formatter: (v: number) => formatCompact(v),
        },
        splitLine: { lineStyle: { color: isDark.value ? '#374151' : '#f3f4f6', type: 'dashed' } },
      },
      {
        gridIndex: 1,
        axisLabel: {
          color: isDark.value ? '#6b7280' : '#9ca3af', fontSize: 10,
          formatter: (v: number) => formatCompact(Math.abs(v)),
        },
        splitLine: { lineStyle: { color: isDark.value ? '#374151' : '#f3f4f6', type: 'dashed' } },
      },
    ],
    series: [
      {
        name: s_projected,
        type: 'line',
        xAxisIndex: 0,
        yAxisIndex: 0,
        data: balances,
        smooth: true,
        symbol: 'none',
        lineStyle: { width: 2.5 },
        itemStyle: { color: '#3b82f6' },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: 'rgba(59,130,246,0.18)' },
            { offset: 1, color: 'rgba(59,130,246,0.01)' },
          ]),
        },
        markLine: {
          symbol: 'none',
          data: [
            {
              xAxis: todayStr,
              lineStyle: { color: '#6366f1', type: 'dashed', width: 1.5 },
              label: { formatter: t('reports.forecast.chart.today'), position: 'insideStartTop', color: '#6366f1', fontSize: 10 },
            },
            {
              yAxis: 0,
              lineStyle: { color: '#ef4444', type: 'solid', width: 1 },
              label: { formatter: t('reports.forecast.chart.zero_line'), position: 'insideEndTop', color: '#ef4444', fontSize: 10 },
            },
          ],
        },
        markArea: {
          silent: true,
          data: result.value.negativeDays.length > 0 ? [[
            { yAxis: -Infinity, itemStyle: { color: 'rgba(239,68,68,0.06)' } },
            { yAxis: 0 },
          ]] : [],
        },
      },
      {
        name: s_incoming,
        type: 'bar',
        xAxisIndex: 1,
        yAxisIndex: 1,
        data: incoming,
        itemStyle: { color: '#10b981', borderRadius: [3, 3, 0, 0] },
        barMaxWidth: 20,
      },
      {
        name: s_outgoing,
        type: 'bar',
        xAxisIndex: 1,
        yAxisIndex: 1,
        data: outgoing.map(v => -Math.abs(v as number)),
        itemStyle: { color: '#ef4444', borderRadius: [3, 3, 0, 0] },
        barMaxWidth: 20,
      },
    ],
  }
}

function drawChart() {
  if (!chartEl.value || !result.value) return
  if (!chart) chart = echarts.init(chartEl.value)
  chart.setOption(buildOption(), { notMerge: true })
  chart.resize()
}

const onResize = () => chart?.resize()

watch(chartEl, (el) => {
  if (el && result.value) {
    rafId = requestAnimationFrame(drawChart)
  }
})

// Re-draw when locale changes
watch([locale, isDark], () => {
  if (chart) drawChart()
})

onMounted(async () => {
  await loadAccounts()
  await runForecast()
  window.addEventListener('resize', onResize)
})

onUnmounted(() => {
  cancelAnimationFrame(rafId)
  window.removeEventListener('resize', onResize)
  chart?.dispose()
  chart = null
})
</script>

<template>
  <div class="forecast-page" :class="{ 'dark': isDark }">
    <!-- Header -->
    <div class="page-header" :class="{ 'dark': isDark }">
      <h1 class="page-title" :class="{ 'dark': isDark }">📈 {{ $t('reports.forecast.title') }}</h1>

      <div class="filter-bar">
        <!-- Horizon buttons -->
        <div class="horizon-group" :class="{ 'dark': isDark }">
          <button
            v-for="h in [30, 60, 90]"
            :key="h"
            class="horizon-btn"
            :class="{ active: horizon === h }"
            @click="horizon = h as any; runForecast()"
          >
            {{ h }}d
          </button>
        </div>

        <!-- Account checkboxes -->
        <div v-if="cashAccounts.length > 0" class="account-filters">
          <span class="filter-label">{{ $t('reports.forecast.accounts') }}</span>
          <NCheckbox
            :checked="allSelected"
            @update:checked="selectedAccountIds = []"
          >{{ $t('reports.forecast.all_cash') }}</NCheckbox>
          <NCheckbox
            v-for="acc in cashAccounts"
            :key="acc.id"
            :value="acc.id"
            :checked="selectedAccountIds.includes(acc.id) || selectedAccountIds.length === 0"
            @update:checked="(val) => {
              if (val) { selectedAccountIds = [...selectedAccountIds.filter(id => id !== acc.id), acc.id] }
              else { selectedAccountIds = selectedAccountIds.filter(id => id !== acc.id) }
            }"
          >{{ acc.name }}</NCheckbox>
        </div>

        <NButton type="primary" size="small" :loading="loading" @click="runForecast">
          {{ $t('reports.forecast.refresh') }}
        </NButton>
      </div>
    </div>

    <NAlert v-if="error" type="error" :title="error" style="margin: 12px 20px 0" />

    <NSpin :show="loading">
      <div v-if="result" class="content">
        <!-- KPI row -->
        <div class="kpi-row">
          <div class="kpi-card" :class="{ 'dark': isDark }">
            <div class="kpi-label">{{ $t('reports.forecast.summary.today_balance') }}</div>
            <div class="kpi-value" :class="{ negative: result.todayBalance < 0, 'dark': isDark }">
              {{ formatCurrency(String(result.todayBalance)) }}
            </div>
            <div class="kpi-sub">{{ result.accountNames.join(', ') || $t('reports.forecast.summary.all_cash_accounts') }}</div>
          </div>
          <div class="kpi-card" :class="{ 'dark': isDark }">
            <div class="kpi-label">{{ $t('reports.forecast.summary.projected_horizon', { n: horizon }) }}</div>
            <div class="kpi-value" :class="{ negative: (result.forecast[result.forecast.length - 1]?.projectedBalance ?? 0) < 0, 'dark': isDark }">
              {{ formatCurrency(String(result.forecast[result.forecast.length - 1]?.projectedBalance ?? 0)) }}
            </div>
            <div class="kpi-sub">{{ fmtShortDate(result.forecast[result.forecast.length - 1]?.date ?? '') }}</div>
          </div>
          <div class="kpi-card" :class="{ 'warning-card': result.lowestBalance < 0, 'dark': isDark }">
            <div class="kpi-label">{{ $t('reports.forecast.summary.lowest_balance') }}</div>
            <div class="kpi-value negative">
              {{ formatCurrency(String(result.lowestBalance)) }}
            </div>
            <div v-if="result.negativeDays.length > 0" class="kpi-sub">
              ⚠️ {{ $t('reports.forecast.summary.days_below_zero', { count: result.negativeDays.length }) }}
            </div>
            <div v-else class="kpi-sub positive">✓ {{ $t('reports.forecast.summary.no_negative_days') }}</div>
          </div>
          <div class="kpi-card" :class="{ 'dark': isDark }">
            <div class="kpi-label">{{ $t('reports.forecast.summary.recurring_detected') }}</div>
            <div class="kpi-value" :class="{ 'dark': isDark }">{{ result.items.length }}</div>
            <div class="kpi-sub">
              {{ $t('reports.forecast.summary.items_summary', { 
                income: result.items.filter(i => i.type === 'income').length,
                expense: result.items.filter(i => i.type === 'expense').length
              }) }}
            </div>
          </div>
        </div>

        <!-- Forecast chart (dual panel) -->
        <div class="chart-card" :class="{ 'dark': isDark }">
          <div class="chart-card-title">{{ $t('reports.forecast.chart_title', { n: horizon }) }}</div>
          <div ref="chartEl" class="chart-canvas" />
        </div>

        <!-- Detected recurring items -->
        <div class="table-card" :class="{ 'dark': isDark }">
          <div class="table-title">{{ $t('reports.forecast.recurring_title') }}</div>
          <div v-if="result.items.length === 0" class="table-empty">
            {{ $t('reports.forecast.no_patterns') }}
          </div>
          <table v-else class="items-table" :class="{ 'dark': isDark }">
            <thead>
              <tr>
                <th>{{ $t('reports.forecast.table.desc') }}</th>
                <th>{{ $t('reports.forecast.table.type') }}</th>
                <th>{{ $t('reports.forecast.table.freq') }}</th>
                <th>{{ $t('reports.forecast.table.avg_amt') }}</th>
                <th>{{ $t('reports.forecast.table.next_occurrence') }}</th>
                <th>{{ $t('reports.forecast.table.confidence') }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="item in result.items" :key="item.label + item.type" :class="{ 'dark': isDark }">
                <td class="label-cell" :class="{ 'dark': isDark }">{{ item.label }}</td>
                <td>
                  <NTag
                    size="small"
                    :type="item.type === 'income' ? 'success' : 'error'"
                    round
                  >
                    {{ item.type === 'income' ? $t('reports.forecast.table.income_tag') : $t('reports.forecast.table.expense_tag') }}
                  </NTag>
                </td>
                <td class="freq-cell" :class="{ 'dark': isDark }">{{ frequencyLabels[item.frequency] }}</td>
                <td class="amount-cell" :class="[item.type === 'income' ? 'income' : 'expense', isDark ? 'dark' : '']">
                  {{ item.type === 'expense' ? '−' : '+' }}{{ formatCurrency(String(item.avgAmount)) }}
                </td>
                <td class="date-cell" :class="{ 'dark': isDark }">
                  {{ item.nextDates[0] ? fmtShortDate(item.nextDates[0]) : '—' }}
                  <span v-if="item.nextDates.length > 1" class="future-count">
                    {{ $t('reports.forecast.table.more_count', { count: item.nextDates.length - 1 }) }}
                  </span>
                </td>
                <td>
                  <span class="confidence-dot" :style="{ background: confidenceColor[item.confidence] }" />
                  <span class="confidence-label">{{ confidenceLabels[item.confidence] }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Upcoming events timeline (next 14 days) -->
        <div class="table-card" :class="{ 'dark': isDark }">
          <div class="table-title">{{ $t('reports.forecast.upcoming_title') }}</div>
          <div class="timeline">
            <template v-for="day in result.forecast.slice(0, 14)" :key="day.date">
              <div v-if="day.incoming > 0 || day.outgoing > 0" class="timeline-row" :class="{ 'neg-row': day.isNegative, 'dark': isDark }">
                <div class="tl-date" :class="{ 'dark': isDark }">{{ fmtShortDate(day.date) }}</div>
                <div class="tl-events">
                  <span v-if="day.incoming > 0" class="tl-income">+{{ formatCurrency(String(day.incoming)) }}</span>
                  <span v-if="day.outgoing > 0" class="tl-expense">−{{ formatCurrency(String(day.outgoing)) }}</span>
                </div>
                <div class="tl-balance" :class="{ negative: day.isNegative, 'dark': isDark }">
                  {{ formatCurrency(String(day.projectedBalance)) }}
                </div>
              </div>
            </template>
            <div v-if="result.forecast.slice(0, 14).every(d => d.incoming === 0 && d.outgoing === 0)" class="table-empty">
              {{ $t('reports.forecast.no_upcoming') }}
            </div>
          </div>
        </div>
      </div>
    </NSpin>
  </div>
</template>

<style scoped>
.forecast-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow-y: auto;
  background: #f8f8fc;
}

.forecast-page.dark {
  background: #101014;
}

/* Header */
.page-header {
  padding: 14px 20px;
  border-bottom: 1px solid #efeff5;
  background: #fff;
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  flex-shrink: 0;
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
}

.page-title.dark {
  color: #ffffff;
}

.filter-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.filter-label {
  font-size: 0.8rem;
  color: #6b7280;
  font-weight: 500;
}

/* Horizon toggle */
.horizon-group {
  display: flex;
  background: #f3f4f6;
  border-radius: 8px;
  padding: 3px;
  gap: 2px;
}

.horizon-group.dark {
  background: #18181c;
  border-color: #2d2d30;
}

.horizon-btn {
  border: none;
  background: transparent;
  padding: 4px 12px;
  border-radius: 6px;
  font-size: 0.82rem;
  font-weight: 600;
  color: #6b7280;
  cursor: pointer;
  transition: all 0.15s;
}

.horizon-btn.active {
  background: #fff;
  color: #1a1a2e;
  box-shadow: 0 1px 3px rgba(0,0,0,0.12);
}

.horizon-btn.active.dark {
  background: #2d2d30;
  color: #ffffff;
}

.account-filters {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

/* Content */
.content {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* KPI row */
.kpi-row {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 12px;
}

.kpi-card {
  background: #fff;
  border: 1px solid #e8e8ee;
  border-radius: 12px;
  padding: 16px 20px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.05);
}

.kpi-card.dark {
  background: #18181c;
  border-color: #2d2d30;
}

.warning-card {
  border-color: #fca5a5;
  background: #fff7f7;
}

.warning-card.dark {
  background: #2d1818;
  border-color: #5c2020;
}

.kpi-label {
  font-size: 0.72rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #8c8fa8;
  margin-bottom: 6px;
}

.kpi-value {
  font-size: 1.35rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: #1a1a2e;
}

.kpi-value.dark {
  color: #f1f5f9;
}

.kpi-value.negative { color: #ef4444; }

.kpi-sub {
  font-size: 0.72rem;
  color: #8c8fa8;
  margin-top: 4px;
}

.kpi-sub.positive { color: #10b981; }

/* Chart */
.chart-card {
  background: #fff;
  border: 1px solid #e8e8ee;
  border-radius: 16px;
  padding: 20px 24px 16px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.05);
}

.chart-card.dark {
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
  height: 380px;
}

/* Table card */
.table-card {
  background: #fff;
  border: 1px solid #e8e8ee;
  border-radius: 16px;
  padding: 20px 24px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.05);
}

.table-card.dark {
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

.table-empty {
  color: #9ca3af;
  font-style: italic;
  font-size: 0.85rem;
  padding: 8px 0;
}

/* Recurring items table */
.items-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.84rem;
}

.items-table thead th {
  text-align: left;
  font-size: 0.71rem;
  font-weight: 600;
  color: #8c8fa8;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 0 8px 8px;
  border-bottom: 1px solid #f3f4f6;
}

.items-table.dark thead th {
  border-bottom-color: #2d2d30;
}

.items-table tbody td {
  padding: 10px 8px;
  border-bottom: 1px solid #f9f9fb;
  color: #374151;
  vertical-align: middle;
}

.items-table.dark tbody td {
  border-bottom-color: #2d2d30;
}

.items-table tbody tr:last-child td { border-bottom: none; }

.items-table tbody tr:last-child td { border-bottom: none; }

.label-cell { font-weight: 600; color: #1a1a2e; max-width: 200px; }
.label-cell.dark { color: #f1f5f9; }
.freq-cell  { color: #6b7280; }
.freq-cell.dark { color: #9ca3af; }
.amount-cell { font-weight: 700; font-variant-numeric: tabular-nums; }
.amount-cell.dark:not(.income):not(.expense) { color: #f1f5f9; }
.income { color: #10b981; }
.expense { color: #ef4444; }
.date-cell { color: #374151; }
.date-cell.dark { color: #f1f5f9; }
.future-count { font-size: 0.72rem; color: #9ca3af; margin-left: 4px; }

.confidence-dot {
  display: inline-block;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  margin-right: 5px;
  vertical-align: middle;
}

.confidence-label {
  font-size: 0.78rem;
  color: #6b7280;
  text-transform: capitalize;
}

/* Timeline */
.timeline {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.timeline-row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 12px;
  border-radius: 8px;
  background: #f9fafb;
  font-size: 0.83rem;
}

.timeline-row.dark { background: #1c1c20; }
.timeline-row.neg-row { background: #fff5f5; }
.timeline-row.neg-row.dark { background: #2d1818; }

.tl-date { width: 70px; font-weight: 600; color: #374151; flex-shrink: 0; }
.tl-date.dark { color: #9ca3af; }
.tl-events { flex: 1; display: flex; gap: 10px; }
.tl-income  { color: #10b981; font-weight: 600; }
.tl-expense { color: #ef4444; font-weight: 600; }
.tl-balance { font-weight: 700; font-variant-numeric: tabular-nums; color: #1a1a2e; flex-shrink: 0; }
.tl-balance.dark { color: #f1f5f9; }
.tl-balance.negative { color: #ef4444; }

@media (max-width: 900px) {
  .kpi-row { grid-template-columns: 1fr 1fr; }
}
</style>
