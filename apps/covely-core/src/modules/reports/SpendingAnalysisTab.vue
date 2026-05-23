<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, computed, onMounted } from 'vue'
import {
  generateSpendingReport,
  exportTransactionsToCsv,
  getCategoryTransactions,
  type CategoryBreakdownRow,
  type CategoryTransactionDetail
} from '@/services/spendingReportService'
import { NDatePicker, NSelect, NButton, NAlert, NSpin, NModal, NDataTable, NText, useMessage, type DataTableColumns } from 'naive-ui'
import { createAccountsRepo, type Account } from '@/modules/accounts/accountsRepo'
import { createTransactionsRepo, type Transaction } from '@/modules/transactions/transactionsRepo'
import TransactionForm from '@/modules/transactions/TransactionForm.vue'
import SpendingCategoryTable from './SpendingCategoryTable.vue'
import MonthlyBreakdownChart from './MonthlyBreakdownChart.vue'
import { useFormatting } from '@/services/formattingService'
import Big from 'big.js'
import { h, toRefs } from 'vue'
import { spendingReportState } from './reportsState'

const { formatCurrency } = useFormatting()
const { t } = useI18n()
const message = useMessage()
const txnRepo = createTransactionsRepo()
// ── Filter state ──────────────────────────────────────────────────────────────
const { fromTs, toTs, accountId, report } = toRefs(spendingReportState)

const fromDate = ref('')
const toDate = ref('')

const accounts = ref<Account[]>([])
const accountOptions = computed(() => [
  { label: t('transactions.filters.all_accounts'), value: '' },
  ...accounts.value.map(a => ({ label: a.name, value: a.id })),
])

const loading = ref(false)
const error = ref<string | null>(null)

async function loadAccounts() {
  const repo = createAccountsRepo()
  accounts.value = await repo.list(false)
}

// ── Detail Modal state ──────────────────────────────────────────────────────────
const showDetailModal = ref(false)
const detailLoading = ref(false)
const detailTransactions = ref<CategoryTransactionDetail[]>([])
const selectedCategoryName = ref('')
const selectedCategoryKind = ref<'income' | 'expense' | 'repayment'>('expense')

const detailColumns = computed<DataTableColumns<CategoryTransactionDetail>>(() => [
  { title: t('reports.spending.detail_columns.date'), key: 'occurred_on', width: 100 },
  { title: t('reports.spending.detail_columns.account'), key: 'account_name', width: 150 },
  { title: t('reports.spending.detail_columns.description'), key: 'description' },
  { 
    title: t('reports.spending.detail_columns.amount'), 
    key: 'amount', 
    align: 'right',
    width: 120,
    render: (row: CategoryTransactionDetail) => {
      return h('span', { 
        style: { 
          color: selectedCategoryKind.value === 'income' ? '#18a058' : (selectedCategoryKind.value === 'repayment' ? '#2080f0' : '#d03050'),
          fontWeight: '600',
          fontVariantNumeric: 'tabular-nums'
        } 
      }, formatCurrency(row.amount))
    }
  },
  {
    title: t('reports.spending.detail_columns.actions'),
    key: 'actions',
    width: 80,
    align: 'center',
    render: (row: CategoryTransactionDetail) => {
      return h(NButton, {
        size: 'small',
        quaternary: true,
        type: 'primary',
        onClick: (e) => {
          e.stopPropagation() // Prevent row click event
          openEditModal(row)
        }
      }, { default: () => t('common.edit') })
    }
  }
])

// ── Item Editing state ──────────────────────────────────────────────────────────
const showEditModal = ref(false)
const editingTxn = ref<Transaction | null>(null)
const currentRowData = ref<CategoryBreakdownRow | null>(null)

async function openEditModal(row: CategoryTransactionDetail) {
  try {
    const fullTxn = await txnRepo.getById(row.id)
    if (!fullTxn) {
      message.error(t('reports.validation.txn_not_found'))
      return
    }
    editingTxn.value = fullTxn
    showEditModal.value = true
  } catch (e: any) {
    message.error(t('reports.validation.load_txn_failed', { error: e.message }))
  }
}

async function handleEditSubmit(data: any) {
  if (!editingTxn.value) return
  
  try {
    await txnRepo.update(editingTxn.value.id, data)
    message.success(t('reports.validation.update_success'))
    showEditModal.value = false
    
    // Refresh the detail list
    if (currentRowData.value) {
      await refreshBreakdown()
    }
    
    // Refresh the main report totals
    await runReport()
  } catch (e: any) {
    message.error(t('reports.validation.update_failed', { error: e.message }))
  }
}

async function refreshBreakdown() {
  if (!report.value || !currentRowData.value) return
  
  detailLoading.value = true
  try {
    detailTransactions.value = await getCategoryTransactions(
      report.value.filters,
      currentRowData.value.categoryId,
      currentRowData.value.kind,
      currentRowData.value.transactionType
    )
  } catch (e: any) {
    console.error(e)
  } finally {
    detailLoading.value = false
  }
}

async function handleCategoryClick(row: CategoryBreakdownRow) {
  if (!report.value) return
  
  currentRowData.value = row
  selectedCategoryName.value = row.categoryName
  selectedCategoryKind.value = row.kind
  showDetailModal.value = true
  detailLoading.value = true
  detailTransactions.value = []

  try {
    detailTransactions.value = await getCategoryTransactions(
      report.value.filters,
      row.categoryId,
      row.kind,
      row.transactionType
    )
  } catch (e: any) {
    console.error(e)
  } finally {
    detailLoading.value = false
  }
}

async function runReport() {
  if (!fromTs.value || !toTs.value) return
  fromDate.value = new Date(fromTs.value).toISOString().split('T')[0]
  toDate.value = new Date(toTs.value).toISOString().split('T')[0]

  loading.value = true
  error.value = null
  try {
    report.value = await generateSpendingReport({
      fromDate: fromDate.value,
      toDate: toDate.value,
      accountId: accountId.value || undefined,
    })
  } catch (e: any) {
    error.value = e.message || String(e)
  } finally {
    loading.value = false
  }
}

async function handleExport() {
  if (!report.value) return
  const csv = await exportTransactionsToCsv(report.value.filters)
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `spending-report-${report.value.filters.fromDate}-to-${report.value.filters.toDate}.csv`
  a.click()
  URL.revokeObjectURL(url)
}

onMounted(async () => {
  await loadAccounts()
  await runReport()   // auto-run with YTD defaults
})
</script>

<template>
  <div class="reports-page">
    <!-- Header + filter bar -->
    <div class="page-header">
      <h1 class="page-title">📊 {{ $t('reports.spending.title') }}</h1>
      <div class="filter-bar">
        <NDatePicker
          v-model:value="fromTs"
          type="date"
          size="small"
          :placeholder="$t('common.from_date')"
          style="width: 150px"
          clearable
        />
        <NDatePicker
          v-model:value="toTs"
          type="date"
          size="small"
          :placeholder="$t('common.to_date')"
          style="width: 150px"
          clearable
        />
        <NSelect
          v-model:value="accountId"
          :options="accountOptions"
          size="small"
          style="width: 180px"
          :placeholder="$t('transactions.filters.all_accounts')"
          clearable
        />
        <NButton type="primary" size="small" :loading="loading" @click="runReport">
          {{ $t('reports.spending.run_report') }}
        </NButton>
        <NButton
          v-if="report"
          size="small"
          @click="handleExport"
        >
          ⬇ {{ $t('reports.spending.export_csv') }}
        </NButton>
      </div>
    </div>

    <NAlert v-if="error" type="error" :title="error" style="margin: 0 20px 12px" />

    <NSpin :show="loading">
      <div class="spin-content-wrapper">
        <div v-if="report" class="report-body">
          <!-- Summary KPI cards -->
          <section class="summary-row">
            <div class="kpi">
              <div class="kpi-label">{{ $t('reports.spending.summary.income') }}</div>
              <div class="kpi-value income">{{ formatCurrency(report.summary.income) }}</div>
            </div>
            <div class="kpi">
              <div class="kpi-label">{{ $t('reports.spending.summary.expenses') }}</div>
              <div class="kpi-value expense">{{ formatCurrency(report.summary.expense) }}</div>
            </div>
            <div class="kpi">
              <div class="kpi-label">{{ $t('reports.spending.summary.loan_repayments') }}</div>
              <div class="kpi-value repayments">{{ formatCurrency(report.summary.repayments) }}</div>
            </div>
            <div class="kpi">
              <div class="kpi-label">{{ $t('reports.spending.summary.net_cash_flow') }}</div>
              <div
                class="kpi-value"
                :style="{ color: new Big(report.summary.netCashFlow).gte(0) ? '#18a058' : '#d03050' }"
              >
                {{ new Big(report.summary.netCashFlow).gte(0) ? '+' : '' }}{{ formatCurrency(report.summary.netCashFlow) }}
              </div>
            </div>
            <div class="kpi">
              <div class="kpi-label">{{ $t('reports.spending.summary.savings_rate') }}</div>
              <div
                class="kpi-value"
                :style="{ color: (report.summary.savingsRatePct ?? 0) >= 20 ? '#18a058' : '#d97706' }"
              >
                {{ (report.summary.savingsRatePct !== null && !isNaN(report.summary.savingsRatePct)) ? report.summary.savingsRatePct.toFixed(1) + '%' : '—' }}
              </div>
            </div>
          </section>

          <!-- Monthly chart -->
          <section>
            <MonthlyBreakdownChart :data="report.monthly" />
          </section>

          <!-- Monthly breakdown table -->
          <section class="panel">
            <div class="panel-title">{{ $t('reports.spending.monthly_breakdown') }}</div>
            <table class="compact-table">
              <thead>
                <tr>
                  <th>{{ $t('reports.spending.monthly_table.month') }}</th>
                  <th class="right">{{ $t('reports.spending.monthly_table.income') }}</th>
                  <th class="right">{{ $t('reports.spending.monthly_table.expenses') }}</th>
                  <th class="right">{{ $t('reports.spending.monthly_table.repayments') }}</th>
                  <th class="right">{{ $t('reports.spending.monthly_table.net') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in report.monthly" :key="row.month">
                  <td class="mono">{{ row.month }}</td>
                  <td class="right mono income">{{ formatCurrency(row.income) }}</td>
                  <td class="right mono expense">{{ formatCurrency(row.expense) }}</td>
                  <td class="right mono repayments">{{ formatCurrency(row.repayments) }}</td>
                  <td
                    class="right mono"
                    :style="{ color: new Big(row.net).gte(0) ? '#18a058' : '#d03050', fontWeight: 600 }"
                  >
                    {{ new Big(row.net).gte(0) ? '+' : '' }}{{ formatCurrency(row.net) }}
                  </td>
                </tr>
                <tr v-if="report.monthly.length === 0">
                  <td colspan="4" class="empty">{{ $t('reports.spending.no_data') }}</td>
                </tr>
              </tbody>
            </table>
          </section>

          <!-- Category breakdown tables -->
          <section class="cat-grid">
            <SpendingCategoryTable :rows="report.incomeCategories" kind="income" @row-click="handleCategoryClick" />
            <SpendingCategoryTable :rows="report.expenseCategories" kind="expense" @row-click="handleCategoryClick" />
          </section>

          <!-- Repayments table (full width below or separate row) -->
          <section v-if="report?.repaymentCategories?.length">
            <SpendingCategoryTable :rows="report.repaymentCategories" kind="repayment" @row-click="handleCategoryClick" />
          </section>
        </div>

        <div v-else-if="!loading" class="empty-state">
          {{ $t('reports.spending.empty_state') }}
        </div>
      </div>
    </NSpin>

    <!-- Detail Breakdown Modal -->
    <NModal v-model:show="showDetailModal" preset="card" style="width: 900px; max-width: 95vw" :title="$t('reports.spending.detail_modal_title', { category: selectedCategoryName })">
       <div v-if="detailLoading" style="padding: 40px; text-align: center">
         <NSpin size="large" />
         <div style="margin-top: 12px; color: #8c8fa8">{{ $t('reports.spending.fetching_details') }}</div>
       </div>
       <div v-else>
         <div style="margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-end">
           <NText depth="3">
             {{ $t('reports.spending.showing_txns', { count: detailTransactions.length }) }}
           </NText>
         </div>
         <NDataTable 
           :columns="detailColumns" 
           :data="detailTransactions" 
           size="small" 
           :pagination="{ pageSize: 12 }" 
           striped
           bordered
         />
       </div>
    </NModal>

    <!-- Transaction Editor Modal -->
    <NModal v-model:show="showEditModal" preset="card" :title="$t('transactions.edit_transaction')" style="width: 800px; max-width: 95vw">
      <TransactionForm 
        :editing-transaction="editingTxn" 
        :accounts="accounts" 
        @submit="handleEditSubmit"
        @cancel="showEditModal = false" 
      />
    </NModal>
  </div>
</template>

<style scoped>
.reports-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow-y: auto;
  background: #f8f8fc;
  transition: background 0.3s ease;
}

:global(.dark) .reports-page {
  background: #101014;
}

.page-header {
  padding: 16px 20px;
  border-bottom: 1px solid #efeff5;
  background: #fff;
  display: flex;
  align-items: center;
  gap: 16px;
  flex-wrap: wrap;
  flex-shrink: 0;
  transition: background 0.3s ease, border-color 0.3s ease;
}

:global(.dark) .page-header {
  background: #18181c;
  border-color: #2d2d30;
}

.page-title {
  margin: 0;
  font-size: 1.2rem;
  font-weight: 800;
  color: #1a1a2e;
  white-space: nowrap;
  transition: color 0.3s ease;
}

:global(.dark) .page-title {
  color: #e2e2e9;
}

.filter-bar {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.report-body {
  padding: 16px 20px 24px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* Summary KPIs */
.summary-row {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 12px;
}

.kpi {
  background: #fff;
  border: 1px solid #e8e8ee;
  border-radius: 12px;
  padding: 16px 20px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.05);
  transition: background 0.3s ease, border-color 0.3s ease;
}

:global(.dark) .kpi {
  background: #18181c;
  border-color: #2d2d30;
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
  font-size: 1.4rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: #1a1a2e;
}

:global(.dark) .kpi-value {
  color: #f8f8f8;
}

.income { color: #18a058; }
.expense { color: #d03050; }
.repayments { color: #2080f0; } /* New blue color for repayments */

/* Monthly table panel */
.panel {
  background: #fff;
  border: 1px solid #e8e8ee;
  border-radius: 12px;
  padding: 18px 20px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.05);
  transition: background 0.3s ease, border-color 0.3s ease;
}

:global(.dark) .panel {
  background: #18181c;
  border-color: #2d2d30;
}

.panel-title {
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #8c8fa8;
  margin-bottom: 12px;
  transition: color 0.3s ease;
}

:global(.dark) .panel-title {
  color: #a8a8b3;
}

.compact-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.83rem;
}

.compact-table thead th {
  text-align: left;
  font-size: 0.72rem;
  font-weight: 600;
  color: #8c8fa8;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 0 6px 8px;
  border-bottom: 1px solid #f3f4f6;
}

:global(.dark) .compact-table thead th {
  border-bottom-color: #2d2d30;
}

.compact-table tbody td {
  padding: 8px 6px;
  border-bottom: 1px solid #f9f9fb;
}

:global(.dark) .compact-table tbody td {
  border-bottom-color: #252529;
}

.compact-table tbody tr:last-child td {
  border-bottom: none;
}

.right { text-align: right; }
.mono { font-variant-numeric: tabular-nums; }
.empty { color: #9ca3af; font-style: italic; text-align: center; }

/* Category grid */
.cat-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}

.empty-state {
  padding: 40px;
  text-align: center;
  color: #9ca3af;
  font-style: italic;
}

@media (max-width: 1100px) {
  .summary-row { grid-template-columns: repeat(3, 1fr); }
}

@media (max-width: 700px) {
  .summary-row { grid-template-columns: 1fr 1fr; }
  .cat-grid { grid-template-columns: 1fr; }
}
</style>
