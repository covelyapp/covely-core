<script setup lang="ts">
import { ref, onMounted, watch, onUnmounted } from 'vue'
import { useI18n } from 'vue-i18n'
import * as echarts from 'echarts/core'
import { SankeyChart } from 'echarts/charts'
import { TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { usePreferences } from '@/composables/usePreferences'
import { useFormatting } from '@/services/formattingService'
import type { CashFlowData } from '@/services/cashFlowService'

echarts.use([SankeyChart, TooltipComponent, CanvasRenderer])

const props = defineProps<{ data: CashFlowData }>()
const { isDark } = usePreferences()
const { t } = useI18n()
const { formatCurrency } = useFormatting()

const chartEl = ref<HTMLDivElement | null>(null)
let chart: echarts.ECharts | null = null
let isDisposed = false

function getTranslatedName(name: string) {
  let clean = name.replace(' [IN]', '').replace(' [OUT]', '')
  if (clean === 'Cash Flow') return t('reports.cash_flow.sankey.cash_flow')
  if (clean === 'Surplus') return t('reports.cash_flow.sankey.surplus')
  if (clean === 'Uncategorized') return t('reports.cash_flow.sankey.uncategorized')
  return clean
}

function buildOption() {
  const textColor = isDark.value ? '#a3a3a3' : '#64748b'

  return {
    tooltip: {
      trigger: 'item',
      triggerOn: 'mousemove',
      formatter: (params: any) => {
        const val = formatCurrency(String(params.value))
        const cleanName = getTranslatedName(params.name)
        if (params.dataType === 'node') {
          return `<div style="padding: 4px 8px">
            <span style="font-weight: 700">${cleanName}</span>: ${val}
          </div>`
        }
        const sourceName = getTranslatedName(params.data.source)
        const targetName = getTranslatedName(params.data.target)
        return `<div style="padding: 4px 8px">
          <span style="color: #6366f1; font-weight: 700">${sourceName}</span> 
          → 
          <span style="color: #a855f7; font-weight: 700">${targetName}</span>: 
          <br/><strong>${val}</strong>
        </div>`
      },
      backgroundColor: isDark.value ? 'rgba(24, 24, 28, 0.95)' : 'rgba(255, 255, 255, 0.95)',
      borderColor: isDark.value ? '#333' : '#e2e8f0',
      textStyle: { color: isDark.value ? '#eee' : '#1a1a2e' }
    },
    series: [
      {
        type: 'sankey',
        data: props.data.nodes.map(n => ({
          ...n,
          itemStyle: {
            color: n.name === 'Cash Flow' ? '#6366f1' : 
                   n.name === 'Surplus [OUT]' ? '#10b981' : 
                   undefined
          }
        })),
        links: props.data.links.map(l => ({ ...l })),
        emphasis: {
          focus: 'adjacency'
        },
        levels: [
          {
            depth: 0,
            itemStyle: { color: '#8b5cf6' },
            lineStyle: { color: 'gradient', opacity: 0.25 }
          },
          {
            depth: 1,
            itemStyle: { color: '#6366f1' },
            lineStyle: { color: 'gradient', opacity: 0.25 }
          },
          {
            depth: 2,
            itemStyle: { color: '#94a3b8' },
            lineStyle: { color: 'gradient', opacity: 0.25 }
          }
        ],
        lineStyle: {
          color: 'gradient',
          curveness: 0.5,
          opacity: 0.3
        },
        label: {
          color: textColor,
          fontSize: 11,
          fontFamily: 'Inter, system-ui, sans-serif',
          formatter: (params: any) => getTranslatedName(params.name)
        },
        roam: true,
        nodeGap: 24,
        layoutIterations: 32
      }
    ]
  }
}

function initChart() {
  if (!chartEl.value || isDisposed) return
  if (!chart) chart = echarts.init(chartEl.value)
  chart.setOption(buildOption())
}

const onResize = () => {
  if (!isDisposed) chart?.resize()
}

onMounted(() => {
  initChart()
  window.addEventListener('resize', onResize)
})

onUnmounted(() => {
  isDisposed = true
  window.removeEventListener('resize', onResize)
  if (chart) {
    chart.dispose()
    chart = null
  }
})

watch(() => props.data, () => {
  if (chart && !isDisposed) {
    chart.setOption(buildOption(), { notMerge: true })
  }
}, { deep: true })

watch(isDark, () => {
  if (chart && !isDisposed) {
    chart.setOption(buildOption())
  }
})

// Re-draw on language change
watch(() => t('reports.cash_flow.sankey.cash_flow'), () => {
  if (chart && !isDisposed) {
    chart.setOption(buildOption())
  }
})
</script>

<template>
  <div class="cashflow-sankey">
    <div v-if="data.nodes.length <= 1" class="empty-hint">
      {{ $t('reports.cash_flow.sankey.empty_hint') }}
    </div>
    <div v-else ref="chartEl" class="chart-canvas" />
  </div>
</template>

<style scoped>
.cashflow-sankey {
  width: 100%;
  height: 100%;
}
.chart-canvas {
  width: 100%;
  height: 480px;
}
.empty-hint {
  height: 400px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #94a3b8;
  font-style: italic;
  font-size: 0.9rem;
}
</style>
