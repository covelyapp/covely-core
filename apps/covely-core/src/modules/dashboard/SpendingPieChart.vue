<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import type { SpendingSlice } from '@/services/dashboardService'
import * as echarts from 'echarts/core'
import { PieChart } from 'echarts/charts'
import { TooltipComponent, LegendComponent, GraphicComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { useI18n } from 'vue-i18n'
import { useFormatting } from '@/services/formattingService'

echarts.use([PieChart, TooltipComponent, LegendComponent, GraphicComponent, CanvasRenderer])

const props = defineProps<{
  data: SpendingSlice[]
}>()

const emit = defineEmits<{
  selectCategory: [val: { name: string, id: string | null }]
}>()

const { t, te } = useI18n()
const { formatCurrency } = useFormatting()

/**
 * Helper to translate category names stored in the DB.
 * It tries the 'categories.' namespace first, then 'dashboard.spending.' (for Uncategorised),
 * and finally falls back to the raw name.
 */
function translateCategory(name: string): string {
  if (!name) return ''
  if (te(`categories.${name}`)) return t(`categories.${name}`)
  if (te(name)) return t(name) 
  return name
}

const chartEl = ref<HTMLDivElement | null>(null)
let chart: echarts.ECharts | null = null
let rafId = 0

const DEFAULT_COLORS = [
  '#4096ff', '#52c41a', '#722ed1', '#faad14', '#f5222d',
  '#13c2c2', '#eb2f96', '#ad4e00', '#fa8c16', '#a0d911',
]

const total = computed(() => props.data.reduce((sum, s) => sum + s.value, 0))

function buildOption() {
  const totalVal = total.value
  const totalLabel = formatCurrency(totalVal)

  return {
    color: props.data.map((s, i) => s.color ?? DEFAULT_COLORS[i % DEFAULT_COLORS.length]),
    graphic: [{
      type: 'group',
      left: '36%',
      top: 'center',
      children: [
        {
          type: 'text',
          z: 100,
          left: 'center',
          top: -14,
          style: { text: totalLabel, font: 'bold 15px Inter, sans-serif', fill: '#1a1a2e', textAlign: 'center' },
        },
        {
          type: 'text',
          z: 100,
          left: 'center',
          top: 8,
          style: { text: t('dashboard.spending.last_30_days'), font: '11px Inter, sans-serif', fill: '#9ca3af', textAlign: 'center' },
        },
      ],
    }],
    tooltip: {
      trigger: 'item',
      formatter: (params: any) => {
        const pct = totalVal > 0 ? ((params.value / totalVal) * 100).toFixed(1) : '0.0'
        const label = translateCategory(params.name)
        return `<div style="font-weight:600;margin-bottom:4px">${label}</div>
          <div style="font-size:13px">${formatCurrency(params.value)}</div>
          <div style="font-size:11px;color:#8c8fa8">${t('dashboard.spending.of_spending', { pct })}</div>`
      },
    },
    legend: {
      orient: 'vertical',
      right: 8,
      top: 'center',
      icon: 'circle',
      itemWidth: 8,
      itemHeight: 8,
      textStyle: { color: '#374151', fontSize: 11 },
      formatter: (name: string) => {
        const slice = props.data.find(s => s.name === name)
        const label = translateCategory(name)
        if (!slice || totalVal === 0) return label
        return `${label}  ${((slice.value / totalVal) * 100).toFixed(1)}%`
      },
    },
    series: [{
      type: 'pie',
      radius: ['42%', '68%'],
      center: ['36%', '50%'],
      avoidLabelOverlap: true,
      label: { show: false },
      emphasis: {
        scale: true,
        scaleSize: 6,
        label: { 
          show: true, 
          fontSize: 12, 
          fontWeight: 'bold', 
          formatter: (params: any) => `${translateCategory(params.name)}\n${params.percent}%`
        },
        itemStyle: { shadowBlur: 16, shadowOffsetX: 0, shadowColor: 'rgba(0,0,0,0.12)' },
      },
      data: props.data.slice(0, 10).map(s => ({ name: s.name, value: s.value, categoryId: s.id })),
    }],
  }
}

function tryInit() {
  const el = chartEl.value
  if (!el) return
  if (!chart) {
    chart = echarts.init(el)
    chart.on('click', (params: any) => {
      if (params.data) {
        emit('selectCategory', { name: translateCategory(params.name), id: params.data.categoryId })
      }
    })
  }
  chart.setOption(buildOption(), { notMerge: true })
  chart.resize()
}

const onResize = () => chart?.resize()

onMounted(() => {
  rafId = requestAnimationFrame(tryInit)
  window.addEventListener('resize', onResize)
})

onUnmounted(() => {
  cancelAnimationFrame(rafId)
  window.removeEventListener('resize', onResize)
  chart?.dispose()
  chart = null
})

watch(() => props.data, () => {
  if (chart) {
    chart.setOption(buildOption(), { notMerge: true })
  } else {
    rafId = requestAnimationFrame(tryInit)
  }
}, { deep: true })
</script>

<template>
  <div class="pie-card">
    <div class="pie-card-header">
      <div class="pie-card-title">{{ $t('dashboard.spending.title') }}</div>
      <div class="pie-card-subtitle">{{ $t('dashboard.spending.subtitle') }}</div>
    </div>

    <!-- Always rendered so chartEl ref is always available -->
    <div ref="chartEl" class="pie-canvas" />

    <!-- Overlay empty state on top when no data -->
    <div v-if="data.length === 0" class="pie-empty">
      <div class="pie-empty-icon">🧾</div>
      <div class="pie-empty-text">{{ $t('dashboard.spending.empty') }}</div>
    </div>
  </div>
</template>

<style scoped>
.pie-card {
  background: #fff;
  border: 1px solid #e8e8ee;
  border-radius: 16px;
  padding: 20px 24px 12px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.06);
  display: flex;
  flex-direction: column;
  position: relative;
}

.pie-card-header {
  margin-bottom: 12px;
}

.pie-card-title {
  font-size: 0.85rem;
  font-weight: 700;
  color: #1a1a2e;
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.pie-card-subtitle {
  font-size: 0.72rem;
  color: #9ca3af;
  margin-top: 2px;
}

.pie-canvas {
  width: 100%;
  height: 240px;
}

.pie-empty {
  position: absolute;
  inset: 0;
  top: 56px; /* below header */
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  background: #fff;
  border-radius: 0 0 16px 16px;
}

.pie-empty-icon {
  font-size: 2rem;
  opacity: 0.4;
}

.pie-empty-text {
  font-size: 0.8rem;
  color: #9ca3af;
  font-style: italic;
}
</style>
