<script setup lang="ts">
import type { KpiCard } from '@/services/dashboardService'
import { usePreferences } from '@/composables/usePreferences'
import { useFormatting } from '@/services/formattingService'
import { useI18n } from 'vue-i18n'
import Big from 'big.js'

const props = defineProps<{
  card: KpiCard
}>()

const { t } = useI18n()
const { isDark } = usePreferences()
const { formatCurrency } = useFormatting()

function formatDelta(val: string | null): string {
  if (val === null) return '—'
  const isPositive = new Big(val).gt(0)
  return `${isPositive ? '+' : ''}${formatCurrency(val)}`
}

function trendClass(): string {
  const { trendDirection, invertTrend } = props.card
  if (trendDirection === 'flat') return 'chip-neutral'
  const isGood = invertTrend
    ? trendDirection === 'down'
    : trendDirection === 'up'
  return isGood ? 'chip-positive' : 'chip-negative'
}

function trendLabel(): string {
  const { trendDirection, label } = props.card
  if (trendDirection === 'flat') return t('dashboard.kpi.no_change')
  if (label === 'dashboard.total_liabilities') {
    return trendDirection === 'up' ? t('dashboard.kpi.liabilities_growing') : t('dashboard.kpi.liabilities_reducing')
  }
  return trendDirection === 'up' ? t('dashboard.kpi.up_from_last') : t('dashboard.kpi.down_from_last')
}

function valueClass(): string {
  if (props.card.label === 'dashboard.net_worth') return 'value-prominent'
  return ''
}
</script>

<template>
  <div class="kpi-card" :class="{ 'dark': isDark }">
    <div class="kpi-label">{{ $t(card.label) }}</div>
    <div :class="['kpi-value', valueClass()]" :style="{ color: isDark && card.label !== 'dashboard.net_worth' ? '#ffffff' : undefined }">
      {{ formatCurrency(card.value) }}
    </div>
    <div class="kpi-footer">
      <span :class="['trend-chip', trendClass(), { 'dark': isDark }]">{{ trendLabel() }}</span>
      <span v-if="card.delta !== null" class="delta-text" :class="{ 'dark': isDark }">
        {{ formatDelta(card.delta) }} {{ $t('dashboard.kpi.vs_last_period') }}
      </span>
    </div>
  </div>
</template>

<style scoped>
.kpi-card {
  background: #ffffff;
  border: 1px solid #e8e8ee;
  border-radius: 12px;
  padding: 20px 24px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
  transition: all 0.2s ease;
}

.kpi-card.dark {
  background: #18181c;
  border-color: #2d2d30;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
}

.kpi-card:hover {
  box-shadow: 0 4px 12px rgba(0,0,0,0.1);
}

.kpi-card.dark:hover {
  box-shadow: 0 8px 24px rgba(0, 0, 0, 0.6);
  border-color: #3b3b3f;
}

.kpi-label {
  font-size: 0.78rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #8c8fa8;
}

.kpi-value {
  font-size: 1.6rem;
  font-weight: 700;
  color: #1a1a2e;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
  transition: color 0.2s;
}

.value-prominent {
  font-size: 2rem;
  color: #18a058;
}

.kpi-footer {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
  margin-top: 4px;
}

.trend-chip {
  font-size: 0.72rem;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: 20px;
  display: inline-block;
  transition: all 0.2s;
}

.chip-positive {
  background: #eaf7ef;
  color: #18a058;
}

.chip-positive.dark {
  background: rgba(24, 160, 88, 0.15);
}

.chip-negative {
  background: #fef0f0;
  color: #d03050;
}

.chip-negative.dark {
  background: rgba(208, 48, 80, 0.15);
}

.chip-neutral {
  background: #f3f3f5;
  color: #8c8fa8;
}

.chip-neutral.dark {
  background: #2d2d30;
}

.delta-text {
  font-size: 0.72rem;
  color: #8c8fa8;
}

.delta-text.dark {
  color: #6b7280;
}
</style>
