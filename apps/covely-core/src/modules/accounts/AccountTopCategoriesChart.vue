<script setup lang="ts">
import { ref, onMounted, watch, onUnmounted } from 'vue'
import * as echarts from 'echarts/core'
import { BarChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { useFormatting } from '@/services/formattingService'
import { usePreferences } from '@/composables/usePreferences'

echarts.use([BarChart, GridComponent, TooltipComponent, CanvasRenderer])

const props = defineProps<{
  data: { categoryName: string; total: string; categoryColor: string | null }[]
  currencyCode?: string
}>()

const { formatCurrency } = useFormatting()
const { isDark, preferences } = usePreferences()

const chartEl = ref<HTMLDivElement | null>(null)
let chart: echarts.ECharts | null = null

function buildOption() {
  // Sort data descending by value to show largest at top
  const sortedData = [...props.data].sort((a, b) => Number(a.total) - Number(b.total))
  
  const categories = sortedData.map(d => d.categoryName)
  const values = sortedData.map(d => ({
    value: Number(d.total),
    itemStyle: { color: d.categoryColor || '#2080f0', borderRadius: [0, 3, 3, 0] }
  }))

  const textColor = isDark.value ? '#a8a8b3' : '#8c8fa8'
  const mutedTextColor = isDark.value ? '#71717a' : '#9ca3af'
  const axisLineColor = isDark.value ? '#3f3f46' : '#e5e7eb'

  return {
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: isDark.value ? '#1f1f23' : '#fff',
      borderColor: isDark.value ? '#3f3f46' : '#eee',
      textStyle: { color: isDark.value ? '#efeff5' : '#333' },
      formatter(params: any[]) {
        const p = params[0]
        return `<strong>${p.name}</strong><br/>${p.marker} ${formatCurrency(p.value, props.currencyCode)}`
      },
    },
    grid: { top: 10, right: 24, bottom: 20, left: 16, containLabel: true },
    xAxis: {
      type: 'value',
      axisLabel: {
        color: mutedTextColor,
        fontSize: 10,
        formatter: (v: number) => {
          return new Intl.NumberFormat(preferences.value.locale || 'en-AU', {
            style: 'currency',
            currency: props.currencyCode || preferences.value.currency || 'AUD',
            notation: 'compact',
            maximumFractionDigits: 0
          }).format(v)
        },
      },
      splitLine: { show: false },
    },
    yAxis: {
      type: 'category',
      data: categories,
      axisLabel: { 
        color: textColor, 
        fontSize: 11,
        width: 100,
        overflow: 'truncate'
      },
      axisLine: { lineStyle: { color: axisLineColor } },
      axisTick: { show: false },
    },
    series: [
      {
        name: 'Spending',
        type: 'bar',
        data: values,
        barMaxWidth: 24,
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
  if (props.data.length > 0) initChart()
  window.addEventListener('resize', onResize)
})

onUnmounted(() => window.removeEventListener('resize', onResize))

watch(() => props.data, () => {
  if (!chart) initChart()
  chart?.setOption(buildOption(), { notMerge: true })
}, { deep: true, flush: 'post' })

watch(isDark, () => {
  if (chart) chart.setOption(buildOption())
})
</script>

<template>
  <div class="top-categories-chart" :class="{ 'dark': isDark }">
    <div class="chart-title">Top 10 Categories</div>
    <div v-if="data.length === 0" class="empty-hint">No spending data available</div>
    <div v-else ref="chartEl" class="chart-canvas" />
  </div>
</template>

<style scoped>
.top-categories-chart {
  background: #fff;
  border: 1px solid #e8e8ee;
  border-radius: 12px;
  padding: 18px 20px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.05);
  transition: background 0.3s ease, border-color 0.3s ease;
  height: 100%;
  display: flex;
  flex-direction: column;
}
.top-categories-chart.dark {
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
.chart-canvas { 
  width: 100%; 
  flex-grow: 1;
  min-height: 260px;
}
.empty-hint { 
  font-size: 0.82rem; 
  color: #9ca3af; 
  font-style: italic; 
  flex-grow: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}
</style>
