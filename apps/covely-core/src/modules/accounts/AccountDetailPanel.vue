<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, onMounted, watch } from 'vue'
import { NTag, NButton, NSpin, NAlert, NIcon, NStatistic, NGrid, NGridItem } from 'naive-ui'
import { CashOutline as CashIcon } from '@vicons/ionicons5'
import { createAccountsRepo, type AccountWithBalance, calculateMonthlyPayment } from './accountsRepo'
import { createTransactionsRepo, type Transaction } from '@/modules/transactions/transactionsRepo'
import AccountBalanceChart from './AccountBalanceChart.vue'
import AccountTypeMetadata from './AccountTypeMetadata.vue'
import { useFormatting } from '@/services/formattingService'
import { usePreferences } from '@/composables/usePreferences'

const props = defineProps<{
  accountId: string
}>()

const { isDark } = usePreferences()

const emit = defineEmits<{ close: [] }>()

const { t, locale } = useI18n()
const repo = createAccountsRepo()
const txnRepo = createTransactionsRepo()

const account = ref<AccountWithBalance | null>(null)
const balanceHistory = ref<{ date: string; balance: number }[]>([])
const recentTxns = ref<Transaction[]>([])
const dateRange = ref<{ min: string | null; max: string | null }>({ min: null, max: null })
const loading = ref(true)
const error = ref<string | null>(null)
const monthlyPayment = ref<string | null>(null)
const { formatCurrency } = useFormatting()

async function loadData() {
  loading.value = true
  error.value = null
  try {
    const [acct, history, txns, range] = await Promise.all([
      repo.getWithBalance(props.accountId),
      repo.getBalanceHistory(props.accountId),
      txnRepo.list({ account_id: props.accountId, limit: 20 }),
      txnRepo.getDateRange(props.accountId),
    ])
    account.value = acct
    balanceHistory.value = history.map(h => ({ ...h, balance: parseFloat(h.balance) }))
    recentTxns.value = txns
    dateRange.value = { min: range.minDate, max: range.maxDate }
    
    if (acct && acct.type === 'loan') {
      monthlyPayment.value = calculateMonthlyPayment(acct)
    }
  } catch (e: any) {
    error.value = e.message || String(e)
  } finally {
    loading.value = false
  }
}

onMounted(loadData)
watch(() => props.accountId, loadData)

function formatDate(date: string): string {
  const currentLocale = locale.value === 'zh' ? 'zh-CN' : 'en-AU'
  return new Date(date).toLocaleDateString(currentLocale, { day: 'numeric', month: 'short', year: 'numeric' })
}

function formatType(type: string): string {
  return t(`accounts.types.${type}`) || type.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

const typeTagType: Record<string, 'info' | 'success' | 'warning' | 'error' | 'default'> = {
  checking: 'info',
  savings: 'success',
  credit_card: 'warning',
  loan: 'default', // We will use custom color for loan
  investment: 'info',
  property: 'success',
  cash: 'default',
}
</script>

<template>
  <div class="account-detail" :class="{ 'dark': isDark }">
    <!-- Header bar -->
    <div class="detail-header" :class="{ 'dark': isDark }">
      <NButton text size="small" class="back-btn" @click="emit('close')">
        ← {{ $t('accounts.detail.back') }}
      </NButton>
    </div>

    <NSpin :show="loading">
      <NAlert v-if="error" type="error" :title="error" style="margin: 16px 20px" />

      <div v-if="account" class="detail-body">
        <!-- Account hero -->
        <div class="account-hero" :class="{ 'dark': isDark }">
          <div class="hero-left">
            <div class="name-row">
              <NIcon v-if="account.type === 'loan'" :component="CashIcon" color="#D444F1" size="24" style="margin-right: 8px" />
              <h1 class="account-name">{{ account.name }}</h1>
            </div>
            <div v-if="account.institution_name" class="account-institution">
              {{ account.institution_name }}
            </div>
            <div class="account-badges">
              <NTag 
                :type="typeTagType[account.type]" 
                :color="account.type === 'loan' ? { color: '#f9f0ff', textColor: '#D444F1', borderColor: '#D444F1' } : undefined"
                size="small" 
                round
              >
                {{ formatType(account.type) }}
              </NTag>
              <NTag :type="account.classification === 'asset' ? 'success' : 'error'" size="small" round>
                {{ $t(`accounts.classifications.${account.classification}`) }}
              </NTag>
              <NTag v-if="account.is_archived" type="default" size="small">{{ $t('accounts.detail.archived') }}</NTag>
            </div>
            <div v-if="dateRange.min && dateRange.max" class="date-range-hint">
              {{ formatDate(dateRange.min) }} – {{ formatDate(dateRange.max) }}
            </div>
          </div>

          <div class="hero-stats">
            <div class="stat-block">
              <div class="stat-label">
                {{ account.type === 'investment' ? $t('accounts.detail.market_value') : $t('accounts.detail.current_balance') }}
              </div>
              <div
                class="stat-value large"
                :style="{ color: parseFloat(account.current_balance || '0') < 0 ? '#d03050' : '#18a058' }"
              >
                {{ formatCurrency(account.current_balance, account.currency_code) }}
              </div>
            </div>
            <div class="stat-block">
              <div class="stat-label">{{ $t('accounts.detail.opening_balance') }}</div>
              <div class="stat-value">{{ formatCurrency(account.opening_balance, account.currency_code) }}</div>
              <div v-if="account.opening_balance_date" class="stat-sub">
                {{ $t('accounts.detail.as_of') }} {{ formatDate(account.opening_balance_date) }}
              </div>
            </div>
          </div>
        </div>

        <!-- Loan Specific Amortization -->
        <div v-if="account.type === 'loan'" class="loan-summary-card" :class="{ 'dark': isDark }">
          <NGrid :cols="4" x-gap="12">
            <NGridItem>
              <NStatistic :label="$t('accounts.detail.interest_rate')" :value="account.interest_rate || '0.00'">
                <template #suffix>% ({{ account.rate_type === 'fixed' ? $t('accounts.detail.fixed_short') : $t('accounts.detail.var_short') }})</template>
              </NStatistic>
            </NGridItem>
            <NGridItem>
              <NStatistic :label="$t('accounts.form.original_balance')" :value="(account as any).effective_original_balance || '0.00'">
                <template #prefix>$</template>
              </NStatistic>
            </NGridItem>
            <NGridItem>
              <NStatistic :label="$t('accounts.detail.term_remaining')" :value="account.term_months || 0">
                <template #suffix>mo</template>
              </NStatistic>
            </NGridItem>
            <NGridItem>
              <NStatistic :label="$t('accounts.detail.est_payment')" :value="monthlyPayment || '0.00'">
                <template #prefix>$</template>
                <template #suffix>/mo</template>
              </NStatistic>
            </NGridItem>
          </NGrid>
        </div>

        <!-- Balance chart -->
        <AccountBalanceChart
          :data="balanceHistory"
          :classification="account.classification"
          :currency-code="account.currency_code || 'AUD'"
        />

        <!-- Type metadata + recent txns -->
        <div class="bottom-grid">
          <AccountTypeMetadata :type="account.type" :notes="account.notes" />

          <!-- Recent transactions -->
          <div class="panel recent-txns" :class="{ 'dark': isDark }">
            <div class="panel-title" :class="{ 'dark': isDark }">{{ $t('accounts.detail.recent_txns') }}</div>
            <div v-if="recentTxns.length === 0" class="empty-hint">
              {{ $t('accounts.detail.no_txns') }}
            </div>
            <table v-else class="txn-table" :class="{ 'dark': isDark }">
              <thead>
                <tr>
                  <th>{{ $t('common.date') }}</th>
                  <th>{{ $t('common.description') }}</th>
                  <th class="right">{{ $t('common.amount') }}</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="txn in recentTxns" :key="txn.id">
                  <td class="mono date-cell" :class="{ 'dark': isDark }">{{ txn.occurred_on }}</td>
                  <td class="desc-cell" :class="{ 'dark': isDark }">{{ txn.description ?? txn.merchant_name ?? '—' }}</td>
                  <td
                    class="right mono"
                    :style="{
                      color: txn.type === 'income' ? '#18a058' : txn.type === 'expense' ? '#d03050' : '#555',
                      fontWeight: 500,
                    }"
                  >
                    {{ txn.type === 'income' ? '+' : txn.type === 'expense' ? '-' : '' }}{{ formatCurrency(txn.amount, account.currency_code) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </NSpin>
  </div>
</template>

<style scoped>
.account-detail {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow-y: auto;
  background: #f8f8fc;
  transition: background 0.3s ease;
}

.account-detail.dark {
  background: #101014;
}

.detail-header {
  padding: 12px 20px;
  border-bottom: 1px solid #efeff5;
  background: #fff;
  flex-shrink: 0;
  transition: background 0.3s ease, border-color 0.3s ease;
}

.detail-header.dark {
  background: #18181c;
  border-color: #2d2d30;
}

.back-btn {
  color: #4096ff;
  font-weight: 500;
}

.detail-body {
  padding: 20px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

/* Hero */
.account-hero {
  background: #fff;
  border: 1px solid #e8e8ee;
  border-radius: 12px;
  padding: 20px 24px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.05);
  display: flex;
  gap: 24px;
  justify-content: space-between;
  flex-wrap: wrap;
  transition: background 0.3s ease, border-color 0.3s ease;
}

.account-hero.dark {
  background: #18181c;
  border-color: #2d2d30;
}

.hero-left {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.loan-summary-card {
  background: #fff;
  border: 1px solid #e8e8ee;
  border-radius: 12px;
  padding: 16px 20px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.05);
  transition: background 0.3s ease, border-color 0.3s ease;
}

.loan-summary-card.dark {
  background: #18181c;
  border-color: #2d2d30;
}

.name-row {
  display: flex;
  align-items: center;
}

.account-name {
  margin: 0;
  font-size: 1.4rem;
  font-weight: 800;
  color: #1a1a2e;
  transition: color 0.3s ease;
}

.account-name.dark {
  color: #f8f8f8;
}

.account-institution {
  font-size: 0.85rem;
  color: #9ca3af;
}

.account-badges {
  display: flex;
  gap: 6px;
  margin-top: 4px;
  flex-wrap: wrap;
}

.date-range-hint {
  font-size: 0.72rem;
  color: #8c8fa8;
  margin-top: 6px;
  display: flex;
  align-items: center;
  gap: 4px;
}

/* Stats strip */
.hero-stats {
  display: flex;
  gap: 24px;
  flex-wrap: wrap;
  align-items: flex-start;
}

.stat-block {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 110px;
}


.stat-label {
  font-size: 0.7rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  font-weight: 700;
  color: #8c8fa8;
}

.stat-value {
  font-size: 1rem;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: #1a1a2e;
  transition: color 0.3s ease;
}

.stat-value.dark {
  color: #efeff5;
}

.stat-value.large {
  font-size: 1.5rem;
}

.stat-sub {
  font-size: 0.72rem;
  color: #9ca3af;
}

/* Bottom 2-col grid */
.bottom-grid {
  display: grid;
  grid-template-columns: 1fr 1.2fr;
  gap: 16px;
}

/* Recent txn panel */
.panel {
  background: #fff;
  border: 1px solid #e8e8ee;
  border-radius: 12px;
  padding: 18px 20px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.05);
  transition: background 0.3s ease, border-color 0.3s ease;
}

.panel.dark {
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

.panel-title.dark {
  color: #ffffff;
}

.empty-hint {
  color: #9ca3af;
  font-size: 0.82rem;
  font-style: italic;
}

.txn-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.82rem;
}

.txn-table thead th {
  text-align: left;
  font-size: 0.7rem;
  font-weight: 600;
  color: #8c8fa8;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  padding: 0 4px 6px;
  border-bottom: 1px solid #f3f4f6;
}

.txn-table.dark thead th {
  border-bottom-color: #2d2d30;
}

.txn-table tbody td {
  padding: 7px 4px;
  border-bottom: 1px solid #f9f9fb;
  vertical-align: middle;
}

.txn-table.dark tbody td {
  border-bottom-color: #2d2d30;
}

.txn-table tbody tr:last-child td {
  border-bottom: none;
}

.date-cell {
  white-space: nowrap;
  color: #9ca3af;
  font-size: 0.78rem;
  min-width: 80px;
}

.desc-cell {
  color: #333;
  max-width: 200px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.desc-cell.dark {
  color: #f1f5f9;
}

.right { text-align: right; }
.mono { font-variant-numeric: tabular-nums; }

@media (max-width: 800px) {
  .bottom-grid { grid-template-columns: 1fr; }
}
</style>
