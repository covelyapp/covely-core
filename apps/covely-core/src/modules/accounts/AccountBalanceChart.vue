<script setup lang="ts">
import { ref, onMounted, watch, onUnmounted } from 'vue'
import * as echarts from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent, MarkLineComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { useFormatting } from '@/services/formattingService'
import { usePreferences } from '@/composables/usePreferences'

echarts.use([LineChart, GridComponent, TooltipComponent, MarkLineComponent, CanvasRenderer])

const props = defineProps<{
  data: { date: string; balance: number }[]
  classification: 'asset' | 'liability'
  currencyCode?: string
}>()

const chartEl = ref<HTMLDivElement | null>(null)
let chart: echarts.ECharts | null = null

const lineColor = props.classification === 'asset' ? '#18a058' : '#d03050'
const areaColor = props.classification === 'asset'
  ? ['rgba(24,160,88,0.20)', 'rgba(24,160,88,0.02)']
  : ['rgba(208,48,80,0.18)', 'rgba(208,48,80,0.02)']

const { formatCurrency } = useFormatting()
const { locale } = usePreferences()

function fmt(dollars: number) {
  return formatCurrency(dollars, props.currencyCode)
}

function buildOption() {
  const smooth = props.data.length > 5
  const dates = props.data.map(p => p.date)
  const balances = props.data.map(p => +p.balance.toFixed(2))

  return {
    tooltip: {
      trigger: 'axis',
      formatter(params: any[]) {
        const p = params[0]
        return `<strong>${p.axisValue}</strong><br/>${p.marker}Balance: <strong>${fmt(p.data)}</strong>`
      },
    },
    grid: { top: 12, right: 16, bottom: 36, left: 16, containLabel: true },
    xAxis: {
      type: 'category',
      data: dates,
      axisLine: { lineStyle: { color: '#e5e7eb' } },
      axisLabel: {
        color: '#9ca3af',
        fontSize: 11,
        // Show at most ~8 labels
        interval: Math.floor(dates.length / 8),
      },
      axisTick: { show: false },
      boundaryGap: false,
    },
    yAxis: {
      type: 'value',
      axisLabel: {
        color: '#9ca3af',
        fontSize: 11,
        formatter: (v: number) => {
          return new Intl.NumberFormat(locale.value, {
            style: 'currency',
            currency: props.currencyCode || 'AUD',
            notation: 'compact',
            maximumFractionDigits: 1
          }).format(v)
        },
      },
      splitLine: { lineStyle: { color: '#f3f4f6', type: 'dashed' } },
    },
    series: [
      {
        name: 'Balance',
        type: 'line',
        data: balances,
        smooth,
        symbol: smooth ? 'none' : 'circle',
        symbolSize: 6,
        lineStyle: { color: lineColor, width: 2.5 },
        itemStyle: { color: lineColor },
        areaStyle: {
          color: new echarts.graphic.LinearGradient(0, 0, 0, 1, [
            { offset: 0, color: areaColor[0] },
            { offset: 1, color: areaColor[1] },
          ]),
        },
        markLine: {
          silent: true,
          lineStyle: { color: '#e5e7eb', type: 'dashed' },
          data: [{ yAxis: 0, label: { formatter: '0', position: 'insideEndTop', color: '#9ca3af', fontSize: 10 } }],
        },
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

onMounted(() => {
  initChart()
  window.addEventListener('resize', onResize)
})
onUnmounted(() => window.removeEventListener('resize', onResize))
watch(() => props.data, () => chart?.setOption(buildOption(), { notMerge: true }), { deep: true })
</script>

<template>
  <div class="balance-chart-wrapper">
    <div class="chart-header">
      <span class="chart-title">Balance History</span>
      <span v-if="data.length <= 1" class="chart-hint">
        Import more transactions to see trend over time
      </span>
    </div>
    <div v-if="data.length === 0" class="chart-empty">
      No transaction data available
    </div>
    <div v-else ref="chartEl" class="chart-canvas" />
  </div>
</template>

<style scoped>
.balance-chart-wrapper {
  background: #fff;
  border: 1px solid #e8e8ee;
  border-radius: 12px;
  padding: 18px 20px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.05);
}

.chart-header {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 12px;
}

.chart-title {
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #8c8fa8;
}

.chart-hint {
  font-size: 0.72rem;
  color: #9ca3af;
  font-style: italic;
}

.chart-canvas {
  width: 100%;
  height: 200px;
}

.chart-empty {
  height: 80px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #9ca3af;
  font-style: italic;
  font-size: 0.85rem;
}
</style>
