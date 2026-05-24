<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, onMounted, watch, onUnmounted } from 'vue'
import type { MonthlyBreakdownRow } from '@/services/spendingReportService'
import * as echarts from 'echarts/core'
import { BarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { useFormatting } from '@/services/formattingService'
import { usePreferences } from '@/composables/usePreferences'

echarts.use([BarChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer])

const props = defineProps<{ data: MonthlyBreakdownRow[] }>()

const { t } = useI18n()
const { formatCurrency } = useFormatting()
const { isDark, preferences } = usePreferences()

const chartEl = ref<HTMLDivElement | null>(null)
let chart: echarts.ECharts | null = null

function buildOption() {
  const months = props.data.map(r => r.month)
  const income = props.data.map(r => Number(r.income))
  const expense = props.data.map(r => Number(r.expense))
  const repayments = props.data.map(r => Number(r.repayments))

  const incomeLabel = t('reports.spending.chart.income')
  const expenseLabel = t('reports.spending.chart.expenses')
  const repaymentsLabel = t('reports.spending.summary.loan_repayments')
  const netLabel = t('reports.spending.chart.net')

  const textColor = isDark.value ? '#a8a8b3' : '#8c8fa8'
  const mutedTextColor = isDark.value ? '#71717a' : '#9ca3af'
  const splitLineColor = isDark.value ? '#26262a' : '#f3f4f6'
  const axisLineColor = isDark.value ? '#3f3f46' : '#e5e7eb'

  return {
    legend: {
      top: 0,
      right: 0,
      data: [incomeLabel, expenseLabel, repaymentsLabel],
      textStyle: { color: textColor, fontSize: 11 },
      itemWidth: 14,
      itemHeight: 8,
    },
    tooltip: {
      trigger: 'axis',
      backgroundColor: isDark.value ? '#1f1f23' : '#fff',
      borderColor: isDark.value ? '#3f3f46' : '#eee',
      textStyle: { color: isDark.value ? '#efeff5' : '#333' },
      formatter(params: any[]) {
        const month = params[0].axisValue
        const inc = params.find(p => p.seriesName === incomeLabel)?.data ?? 0
        const exp = params.find(p => p.seriesName === expenseLabel)?.data ?? 0
        const rep = params.find(p => p.seriesName === repaymentsLabel)?.data ?? 0
        const net = inc - exp - rep
        const netColor = net >= 0 ? '#18a058' : '#d03050'
        
        const rows = [
          `<strong>${month}</strong>`,
          `${params.find(p => p.seriesName === incomeLabel)?.marker ?? ''}${incomeLabel}: <strong>${formatCurrency(inc)}</strong>`,
          `${params.find(p => p.seriesName === expenseLabel)?.marker ?? ''}${expenseLabel}: <strong>${formatCurrency(exp)}</strong>`,
          `${params.find(p => p.seriesName === repaymentsLabel)?.marker ?? ''}${repaymentsLabel}: <strong>${formatCurrency(rep)}</strong>`,
          `<span style="color:${netColor}">${netLabel}: <strong>${net >= 0 ? '+' : ''}${formatCurrency(net)}</strong></span>`,
        ]
        return rows.join('<br/>')
      },
    },
    grid: { top: 36, right: 16, bottom: 36, left: 16, containLabel: true },
    xAxis: {
      type: 'category',
      data: months,
      axisLabel: { color: mutedTextColor, fontSize: 11 },
      axisLine: { lineStyle: { color: axisLineColor } },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      axisLabel: {
        color: mutedTextColor,
        fontSize: 11,
        formatter: (v: number) => {
          return new Intl.NumberFormat(preferences.value.locale || 'en-AU', {
            style: 'currency',
            currency: preferences.value.currency || 'AUD',
            notation: 'compact',
            maximumFractionDigits: 0
          }).format(v)
        },
      },
      splitLine: { lineStyle: { color: splitLineColor, type: 'dashed' } },
    },
    series: [
      {
        name: incomeLabel,
        type: 'bar',
        data: income,
        itemStyle: { color: '#52c41a', borderRadius: [3, 3, 0, 0] },
        barMaxWidth: 28,
      },
      {
        name: expenseLabel,
        type: 'bar',
        data: expense,
        itemStyle: { color: '#ff4d4f', borderRadius: [3, 3, 0, 0] },
        barMaxWidth: 28,
      },
      {
        name: repaymentsLabel,
        type: 'bar',
        data: repayments,
        itemStyle: { color: '#2080f0', borderRadius: [3, 3, 0, 0] },
        barMaxWidth: 28,
      },
    ],
  }
}

function initChart() {
  if (!chartEl.value) return
  if (!chart) chart = echarts.init(chartEl.value)
  chart.setOption(buildOption())
}

const onResize = () => chart?.resize()
onMounted(() => { initChart(); window.addEventListener('resize', onResize) })
onUnmounted(() => window.removeEventListener('resize', onResize))
watch(() => props.data, () => chart?.setOption(buildOption(), { notMerge: true }), { deep: true })
// Re-build option when locale or theme changes
watch(() => t('reports.spending.chart.income'), () => chart?.setOption(buildOption()))
watch(isDark, () => chart?.setOption(buildOption()))
</script>

<template>
  <div class="monthly-chart">
    <div class="chart-title">{{ $t('reports.spending.chart.title') }}</div>
    <div v-if="data.length === 0" class="empty-hint">{{ $t('reports.spending.no_data') }}</div>
    <div v-else ref="chartEl" class="chart-canvas" />
  </div>
</template>

<style scoped>
.monthly-chart {
  background: #fff;
  border: 1px solid #e8e8ee;
  border-radius: 12px;
  padding: 18px 20px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.05);
  transition: background 0.3s ease, border-color 0.3s ease;
}
:global(.dark) .monthly-chart {
  background: #18181c;
  border-color: #2d2d30;
}
.chart-title {
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #8c8fa8;
  margin-bottom: 12px;
}
.chart-canvas { width: 100%; height: 220px; }
.empty-hint { font-size: 0.82rem; color: #9ca3af; font-style: italic; }
</style>
