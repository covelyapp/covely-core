<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, computed, onMounted, watch } from 'vue'
import Big from 'big.js'
import {
  NDatePicker,
  NButton,
  NSelect,
  NModal,
  NSpin,
  NAlert,
  useMessage,
  type SelectOption,
} from 'naive-ui'
import { createBudgetsRepo, type BudgetRow } from './budgetsRepo'
import BudgetVarianceSummary from './BudgetVarianceSummary.vue'
import BudgetTable from './BudgetTable.vue'
import { usePreferences } from '@/composables/usePreferences'

const repo = createBudgetsRepo()
const message = useMessage()
const { isDark } = usePreferences()
const { t } = useI18n()

// ── Month picker (ms for NDatePicker type=month) ──────────────────────────
const now = new Date()
// currentYM removed as it is unused
const selectedMonthTs = ref<number>(now.getTime())

const selectedYM = computed(() => {
  const d = new Date(selectedMonthTs.value)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
})

// ── Data ──────────────────────────────────────────────────────────────────
const rows = ref<BudgetRow[]>([])
const uncategorised = ref('0.0000')
const loading = ref(false)
const saving = ref(false)

async function loadData() {
  loading.value = true
  try {
    const result = await repo.list(selectedYM.value)
    rows.value = result.rows
    uncategorised.value = result.uncategorised
  } catch (e: any) {
    message.error(t('budgets.validation.load_failed', { error: e.message || String(e) }))
  } finally {
    loading.value = false
  }
}

watch(selectedYM, loadData)
onMounted(loadData)

// ── Summary computed ──────────────────────────────────────────────────────
const summary = computed(() => {
  const totalBudgeted = rows.value.reduce((s, r) => s.plus(r.budget || 0), new Big(0))
  const totalSpent = rows.value.reduce((s, r) => s.plus(r.spent || 0), new Big(0))
  const totalRemaining = totalBudgeted.minus(totalSpent)
  const overCount = rows.value.filter(r => new Big(r.budget || 0).gt(0) && new Big(r.spent || 0).gt(r.budget || 0)).length
  return { 
    totalBudgeted: totalBudgeted.toFixed(4), 
    totalSpent: totalSpent.toFixed(4), 
    totalRemaining: totalRemaining.toFixed(4), 
    overCount 
  }
})

// ── Upsert handler (from inline table) ───────────────────────────────────
async function handleUpsert(categoryId: string, amount: string) {
  saving.value = true
  try {
    await repo.upsert(categoryId, selectedYM.value, amount)
    // Only reload if the component is still mounted (simple check via saving ref)
    if (saving.value) {
      await loadData()
    }
  } catch (e: any) {
    if (saving.value) {
      message.error(e.message || String(e))
    }
  } finally {
    saving.value = false
  }
}

async function handleRemove(id: string) {
  saving.value = true
  try {
    await repo.remove(id)
    await loadData()
  } catch (e: any) {
    message.error(e.message || String(e))
  } finally {
    saving.value = false
  }
}

// ── Copy Forward ──────────────────────────────────────────────────────────
const showCopyModal = ref(false)
const distinctMonths = ref<string[]>([])
const copySourceMonth = ref<string | null>(null)

const copySourceOptions = computed<SelectOption[]>(() =>
  distinctMonths.value
    .filter(m => m !== selectedYM.value)
    .map(m => ({ label: m, value: m }))
)

async function openCopyModal() {
  distinctMonths.value = await repo.getDistinctMonths()
  copySourceMonth.value = null
  showCopyModal.value = true
}

async function handleCopyForward() {
  if (!copySourceMonth.value) return
  saving.value = true
  try {
    const count = await repo.copyForward(copySourceMonth.value, selectedYM.value)
    showCopyModal.value = false
    const msgKey = count === 1 ? 'budgets.copy_success' : 'budgets.copy_success_plural'
    message.success(t(msgKey, { count, month: copySourceMonth.value }))
    await loadData()
  } catch (e: any) {
    message.error(e.message || String(e))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <div class="budget-page" :class="{ 'dark': isDark }">
    <!-- Header -->
    <div class="page-header" :class="{ 'dark': isDark }">
      <h1 class="page-title" :class="{ 'dark': isDark }">💰 {{ $t('budgets.title') }}</h1>
      <div class="header-controls">
        <NDatePicker
          v-model:value="selectedMonthTs"
          type="month"
          size="small"
          style="width: 160px"
        />
        <NButton
          size="small"
          :disabled="loading"
          @click="openCopyModal"
        >
          {{ $t('budgets.copy_from_btn') }}
        </NButton>
      </div>
    </div>

    <NSpin :show="loading">
      <div class="budget-body">
        <!-- KPI cards -->
        <section>
          <BudgetVarianceSummary
            :total-budgeted="summary.totalBudgeted"
            :total-spent="summary.totalSpent"
            :total-remaining="summary.totalRemaining"
            :over-budget-count="summary.overCount"
            :uncategorised="uncategorised"
          />
        </section>

        <!-- Budget table -->
        <section class="table-section" :class="{ 'dark': isDark }">
          <div class="section-title">{{ $t('budgets.category_budget_title', { ym: selectedYM }) }}</div>
          <div class="section-hint">
            {{ $t('budgets.hint') }}
          </div>
          <BudgetTable
            :rows="rows"
            :year-month="selectedYM"
            :saving="saving"
            @upsert="handleUpsert"
            @remove="handleRemove"
          />
          <div v-if="rows.length === 0 && !loading" class="empty-state">
            {{ $t('budgets.empty_state', { ym: selectedYM }) }}
          </div>
        </section>
      </div>
    </NSpin>

    <!-- Copy Forward Modal -->
    <NModal
      v-model:show="showCopyModal"
      preset="card"
      :title="$t('budgets.copy_modal_title')"
      style="width: 380px"
    >
      <NAlert v-if="copySourceOptions.length === 0" type="info" style="margin-bottom: 12px">
        {{ $t('budgets.copy_no_months') }}
      </NAlert>
      <template v-else>
        <p style="margin-top: 0; color: #666">
          {{ $t('budgets.copy_desc', { ym: selectedYM }) }}
        </p>
        <NSelect
          v-model:value="copySourceMonth"
          :options="copySourceOptions"
          :placeholder="$t('budgets.select_source_month')"
          style="margin-bottom: 12px"
        />
        <p style="font-size: 0.8rem; color: #9ca3af; margin: 0">
          {{ $t('budgets.copy_note', { ym: selectedYM }) }}
        </p>
      </template>

      <template #footer>
        <div style="display: flex; justify-content: flex-end; gap: 8px">
          <NButton @click="showCopyModal = false">{{ $t('common.cancel') }}</NButton>
          <NButton
            type="primary"
            :disabled="!copySourceMonth || copySourceOptions.length === 0"
            :loading="saving"
            @click="handleCopyForward"
          >
            {{ $t('common.save') }}
          </NButton>
        </div>
      </template>
    </NModal>
  </div>
</template>

<style scoped>
.budget-page {
  display: flex;
  flex-direction: column;
  height: 100%;
  overflow-y: auto;
  background: #f8f8fc;
  transition: background 0.2s;
}

.budget-page.dark {
  background: #101014;
}

.page-header {
  padding: 16px 20px;
  border-bottom: 1px solid #efeff5;
  background: #fff;
  display: flex;
  align-items: center;
  gap: 16px;
  flex-shrink: 0;
  flex-wrap: wrap;
  transition: background 0.2s, border-color 0.2s;
}

.page-header.dark {
  background: #18181c;
  border-bottom-color: #2d2d30;
}

.page-title {
  margin: 0;
  font-size: 1.2rem;
  font-weight: 800;
  color: #1a1a2e;
  white-space: nowrap;
  transition: color 0.2s;
}

.page-title.dark {
  color: #ffffff;
}

.header-controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.budget-body {
  padding: 16px 20px 32px;
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.table-section {
  background: #fff;
  border: 1px solid #e8e8ee;
  border-radius: 12px;
  padding: 18px 20px;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.05);
  transition: background 0.2s, border-color 0.2s;
}

.table-section.dark {
  background: #18181c;
  border-color: #2d2d30;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
}

.section-title {
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #8c8fa8;
  margin-bottom: 4px;
}

.section-hint {
  font-size: 0.76rem;
  color: #9ca3af;
  margin-bottom: 14px;
}

.empty-state {
  padding: 36px 0;
  text-align: center;
  color: #9ca3af;
  font-style: italic;
  font-size: 0.88rem;
}
</style>
