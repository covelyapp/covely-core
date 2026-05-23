<script setup lang="ts">
import { usePreferences } from '@/composables/usePreferences'
import { useFormatting } from '@/services/formattingService'
import Big from 'big.js'

defineProps<{
  totalBudgeted: string
  totalSpent: string
  totalRemaining: string
  overBudgetCount: number
  uncategorised: string
}>()

const { isDark } = usePreferences()
const { formatCurrency } = useFormatting()

function fmt(val: string | number): string {
  return formatCurrency(val)
}
</script>

<template>
  <div class="variance-summary">
    <div class="kpi" :class="{ 'dark': isDark }">
      <div class="kpi-label">{{ $t('budgets.total_budgeted') }}</div>
      <div class="kpi-value" :class="{ 'dark': isDark }">{{ fmt(totalBudgeted) }}</div>
    </div>

    <div class="kpi" :class="{ 'dark': isDark }">
      <div class="kpi-label">{{ $t('budgets.total_spent') }}</div>
      <div
        class="kpi-value"
        :style="{ color: new Big(totalSpent).gt(totalBudgeted) ? '#d03050' : (isDark ? '#ffffff' : '#1a1a2e') }"
      >
        {{ fmt(totalSpent) }}
      </div>
    </div>

    <div class="kpi" :class="{ 'dark': isDark }">
      <div class="kpi-label">{{ $t('budgets.remaining') }}</div>
      <div
        class="kpi-value"
        :style="{ color: new Big(totalRemaining).lt(0) ? '#d03050' : '#18a058' }"
      >
        {{ fmt(totalRemaining) }}
      </div>
    </div>

    <div class="kpi" :class="{ 'dark': isDark }">
      <div class="kpi-label">{{ $t('budgets.over_budget') }}</div>
      <div
        class="kpi-value"
        :style="{ color: overBudgetCount > 0 ? '#d03050' : '#18a058' }"
      >
        {{ $t(overBudgetCount === 1 ? 'budgets.category' : 'budgets.categories', { count: overBudgetCount }) }}
      </div>
    </div>

    <div v-if="new Big(uncategorised).gt(0)" class="kpi kpi-warn" :class="{ 'dark': isDark }">
      <div class="kpi-label">{{ $t('budgets.uncategorised_spend') }}</div>
      <div class="kpi-value" style="color: #d97706">{{ fmt(uncategorised) }}</div>
      <div class="kpi-hint">{{ $t('budgets.uncategorised_hint') }}</div>
    </div>
  </div>
</template>

<style scoped>
.variance-summary {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}

.kpi {
  flex: 1;
  min-width: 140px;
  background: #fff;
  border: 1px solid #e8e8ee;
  border-radius: 12px;
  padding: 16px 20px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.05);
  transition: background 0.2s, border-color 0.2s;
}

.kpi.dark {
  background: #18181c;
  border-color: #2d2d30;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
}

.kpi-warn {
  border-color: #fcd34d;
  background: #fffbeb;
}

.kpi-warn.dark {
  background: rgba(251, 191, 36, 0.1);
  border-color: rgba(252, 211, 77, 0.4);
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
  transition: color 0.2s;
}

.kpi-value.dark {
  color: #ffffff;
}

.kpi-hint {
  font-size: 0.7rem;
  color: #9ca3af;
  margin-top: 4px;
}
</style>
