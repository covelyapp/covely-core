<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { CategoryBreakdownRow } from '@/services/spendingReportService'
import { useFormatting } from '@/services/formattingService'

const props = defineProps<{
  rows: CategoryBreakdownRow[]
  kind: 'income' | 'expense' | 'repayment'
}>()

const emit = defineEmits<{
  (e: 'row-click', row: CategoryBreakdownRow): void
}>()

const { formatCurrency } = useFormatting()
const { t } = useI18n()

const kindColor = props.kind === 'income' ? '#18a058' : (props.kind === 'repayment' ? '#2080f0' : '#d03050')
const kindLabel = props.kind === 'income' 
  ? t('reports.spending.summary.income') 
  : (props.kind === 'repayment' ? t('reports.spending.summary.loan_repayments') : t('reports.spending.summary.expenses'))
</script>

<template>
  <div class="cat-table">
    <div class="cat-table-header">
      <span class="section-label" :style="{ color: kindColor }">{{ $t('reports.spending.category_table.title', { kind: kindLabel }) }}</span>
    </div>
    <div v-if="rows.length === 0" class="empty">
      {{ $t('reports.spending.category_table.no_data', { kind: kindLabel.toLowerCase() }) }}
    </div>
    <table v-else>
      <thead>
        <tr>
          <th>{{ $t('reports.spending.category_table.columns.category') }}</th>
          <th class="right">{{ $t('reports.spending.category_table.columns.total') }}</th>
          <th class="right">{{ $t('reports.spending.category_table.columns.txns') }}</th>
          <th class="right pct-col">{{ $t('reports.spending.category_table.columns.pct') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="row in rows" :key="row.categoryId ?? 'uncategorised'" class="clickable-row" @click="emit('row-click', row)">
          <td>
            <span class="cat-icon">{{ row.categoryIcon ?? '📁' }}</span>
            <span class="cat-name">{{ row.categoryName }}</span>
          </td>
          <td class="right mono" :style="{ color: kindColor }">{{ formatCurrency(row.total) }}</td>
          <td class="right mono muted">{{ row.txnCount }}</td>
          <td class="right pct-col">
            <div class="pct-wrap">
              <div class="pct-bar" :style="{ width: (!isNaN(row.pctOfSection) ? row.pctOfSection.toFixed(1) : '0') + '%', background: kindColor + '44' }"></div>
              <span class="pct-label">{{ !isNaN(row.pctOfSection) ? row.pctOfSection.toFixed(1) : '0.0' }}%</span>
            </div>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.cat-table {
  background: #fff;
  border: 1px solid #e8e8ee;
  border-radius: 12px;
  padding: 18px 20px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.05);
  transition: background 0.3s ease, border-color 0.3s ease;
}

:global(.dark) .cat-table {
  background: #18181c;
  border-color: #2d2d30;
}

.cat-table-header {
  margin-bottom: 12px;
}

.section-label {
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
}

.empty {
  font-size: 0.82rem;
  color: #9ca3af;
  font-style: italic;
  padding: 12px 0;
}

table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.83rem;
}

thead th {
  text-align: left;
  font-size: 0.72rem;
  font-weight: 600;
  color: #8c8fa8;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 0 4px 8px;
  border-bottom: 1px solid #f3f4f6;
}

:global(.dark) thead th {
  border-bottom-color: #2d2d30;
}

tbody tr {
  border-bottom: 1px solid #f9f9fb;
  transition: background 0.2s ease, border-bottom-color 0.2s ease;
}

:global(.dark) tbody tr {
  border-bottom-color: #252529;
}
tbody tr:last-child {
  border-bottom: none;
}
tbody .clickable-row {
  cursor: pointer;
  position: relative;
}
tbody .clickable-row::after {
  content: '';
  position: absolute;
  left: 0;
  top: 4px;
  bottom: 4px;
  width: 3px;
  background: v-bind(kindColor);
  border-radius: 0 4px 4px 0;
  opacity: 0;
  transition: opacity 0.2s ease;
}
tbody .clickable-row:hover {
  background: #f0f1f5;
}

:global(.dark) tbody .clickable-row:hover {
  background: #252529;
}
tbody .clickable-row:hover::after {
  opacity: 1;
}
tbody td {
  padding: 8px 6px;
  vertical-align: middle;
}

.cat-icon {
  margin-right: 6px;
  font-size: 1rem;
}

.cat-name {
  color: #1a1a2e;
  font-weight: 500;
  transition: color 0.3s ease;
}

:global(.dark) .cat-name {
  color: #f1f5f9;
}

.right { text-align: right; }
.mono { font-variant-numeric: tabular-nums; }
.muted { color: #9ca3af; }

.pct-col { width: 90px; }

.pct-wrap {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

.pct-bar {
  position: absolute;
  right: 0;
  top: 0;
  height: 100%;
  border-radius: 3px;
  min-width: 2px;
}

.pct-label {
  position: relative;
  z-index: 1;
  font-size: 0.75rem;
  color: #5c5f71;
  font-variant-numeric: tabular-nums;
  transition: color 0.3s ease;
}

:global(.dark) .pct-label {
  color: #a8a8b3;
}
</style>
