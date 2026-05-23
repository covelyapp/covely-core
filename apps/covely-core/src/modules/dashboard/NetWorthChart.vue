<script setup lang="ts">
import { ref, onMounted, watch, onUnmounted } from 'vue'
import type { NetWorthPoint } from '@/services/dashboardService'
import * as echarts from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, LegendComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { useI18n } from 'vue-i18n'
import { useFormatting } from '@/services/formattingService'
import { usePreferences } from '@/composables/usePreferences'

echarts.use([LineChart, GridComponent, TooltipComponent, LegendComponent, CanvasRenderer])

const props = defineProps<{
  data: NetWorthPoint[]
}>()

const { t } = useI18n()
const { formatCurrency, formatDate } = useFormatting()
const { isDark } = usePreferences()

const chartEl = ref<HTMLDivElement | null>(null)
let chart: echarts.ECharts | null = null

function buildOption() {
  const smooth = props.data.length > 2
  const dates = props.data.map(p => formatDate(p.date))
  const netWorth = props.data.map(p => parseFloat(p.netWorth || '0'))

  // Find all unique breakdown keys across the dataset
  const breakdownKeys = new Set<string>()
  props.data.forEach(p => {
    Object.keys(p.breakdown).forEach(k => breakdownKeys.add(k))
  })

  // Sort keys: Assets first (positive), Liabilities second (negative)
  const sortedKeys = Array.from(breakdownKeys).sort((a, b) => {
    const isALiab = a.includes('credit_card') || a.includes('loan') || a === 'Liabilities'
    const isBLiab = b.includes('credit_card') || b.includes('loan') || b === 'Liabilities'
    if (isALiab && !isBLiab) return 1
    if (!isALiab && isBLiab) return -1
    return a.localeCompare(b)
  })

  const typeColors: Record<string, string> = {
    'checking': '#4096ff',
    'savings': '#52c41a',
    'investment': '#722ed1',
    'property': '#ad4e00',
    'cash': '#13c2c2',
    'credit_card': '#f5222d',
    'loan': '#fa8c16',
    'Assets': '#91caff',
    'Liabilities': '#ffa39e'
  }

  const series = sortedKeys.map(key => {
    const data = props.data.map(p => p.breakdown[key] || 0)
    
    let name = t(`accounts.types.${key}`)
    if (key === 'Assets') name = t('dashboard.total_assets')
    if (key === 'Liabilities') name = t('dashboard.total_liabilities')

    return {
      name,
      type: 'line',
      stack: undefined,
      data,
      smooth,
      symbol: 'none',
      lineStyle: { width: 1.5 },
      itemStyle: { color: typeColors[key] || '#8c8c8c' }
    }
  })

  // Colors based on theme
  const textColor = isDark.value ? '#a8a8b3' : '#8c8fa8'
  const mutedTextColor = isDark.value ? '#71717a' : '#9ca3af'
  const splitLineColor = isDark.value ? '#26262a' : '#f3f4f6'
  const axisLineColor = isDark.value ? '#3f3f46' : '#e5e7eb'
  const masterLineColor = isDark.value ? '#f8f8f8' : '#1a1a2e'

  // Add the master Net Worth line on top
  series.unshift({
    name: t('dashboard.net_worth'),
    type: 'line',
    stack: undefined,
    data: netWorth,
    smooth,
    symbol: smooth ? 'none' : 'circle',
    symbolSize: 6,
    lineStyle: { color: masterLineColor, width: 3, type: 'solid' },
    itemStyle: { color: masterLineColor },
    z: 10
  } as any)

  return {
    legend: {
      top: 0,
      right: 0,
      type: 'scroll',
      textStyle: { color: textColor, fontSize: 10 },
      itemWidth: 10,
      itemHeight: 6,
      pageIconColor: isDark.value ? '#fff' : '#aaa',
      pageTextStyle: { color: textColor }
    },
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'cross' },
      backgroundColor: isDark.value ? '#1f1f23' : '#fff',
      borderColor: isDark.value ? '#3f3f46' : '#eee',
      textStyle: { color: isDark.value ? '#efeff5' : '#333' },
      formatter(params: any[]) {
        const date = params[0].axisValue
        const sortedParams = [...params].sort((a, b) => Math.abs(b.data) - Math.abs(a.data))
        const borderCol = isDark.value ? '#3f3f46' : '#eee'
        return [
          `<div style="font-weight: bold; border-bottom: 1px solid ${borderCol}; margin-bottom: 4px; padding-bottom: 4px">${date}</div>`,
          ...sortedParams.map(p => {
            return `<div style="display: flex; justify-content: space-between; gap: 16px; font-size: 12px">
              <span>${p.marker} ${p.seriesName}</span>
              <span style="font-weight: bold; font-variant-numeric: tabular-nums">${formatCurrency(p.data)}</span>
            </div>`
          }),
        ].join('')
      },
    },
    grid: { top: 44, right: 16, bottom: 24, left: 16, containLabel: true },
    xAxis: {
      type: 'category',
      data: dates,
      axisLine: { lineStyle: { color: axisLineColor } },
      axisLabel: { color: mutedTextColor, fontSize: 11 },
      axisTick: { show: false },
    },
    yAxis: {
      type: 'value',
      axisLabel: {
        color: mutedTextColor,
        fontSize: 11,
        formatter: (v: number) => {
          if (Math.abs(v) >= 1000) {
            const k = (v / 1000).toFixed(1)
            return `$${k}k`
          }
          return `$${v.toFixed(0)}`
        },
      },
      splitLine: { lineStyle: { color: splitLineColor, type: 'dashed' } },
    },
    series,
  }
}

function initChart() {
  if (!chartEl.value) return
  if (!chart) chart = echarts.init(chartEl.value)
  chart.setOption(buildOption())
}

const onResize = () => chart?.resize()

onMounted(() => {
  initChart()
  window.addEventListener('resize', onResize)
})
onUnmounted(() => window.removeEventListener('resize', onResize))
watch(() => props.data, () => chart?.setOption(buildOption(), { notMerge: true }), { deep: true })
watch(isDark, () => {
  chart?.setOption(buildOption())
})
</script>

<template>
  <div class="net-worth-chart">
    <div v-if="data.length <= 1" class="chart-header">
      <span class="chart-hint">{{ $t('dashboard.net_worth_history_hint') }}</span>
    </div>
    <div ref="chartEl" class="chart-canvas" />
  </div>
</template>

<style scoped>
.net-worth-chart {
  background: #fff;
  border: 1px solid #e8e8ee;
  border-radius: 12px;
  padding: 20px 24px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
  transition: background 0.3s ease, border-color 0.3s ease;
}

:global(.dark) .net-worth-chart {
  background: #18181c;
  border-color: #2d2d30;
}

.chart-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
}

.chart-title {
  font-size: 0.85rem;
  font-weight: 700;
  color: #1a1a2e;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.chart-hint {
  font-size: 0.72rem;
  color: #9ca3af;
  font-style: italic;
}

.chart-canvas {
  width: 100%;
  height: 220px;
}
</style>
