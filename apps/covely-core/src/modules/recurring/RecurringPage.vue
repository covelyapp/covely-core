<script setup lang="ts">
import { ref, onMounted, computed, h } from 'vue'
import { useI18n } from 'vue-i18n'
import { 
  NTabs, NTabPane, NCard, NDataTable, NButton, NIcon, NText, NSpace,
  NAlert, NTag, NEmpty, useMessage, type DataTableColumns,
  NModal, NForm, NFormItem, NInput, NInputNumber, NDatePicker, NSelect
} from 'naive-ui'
import { 
  FlashOutline, 
  TrashOutline, CreateOutline, BanOutline 
} from '@vicons/ionicons5'
import { createRecurringRepo, type RecurringPattern, type RecurringCandidate } from './recurringRepo'
import { createRecurringService } from '@/services/recurringService'
import { useFormatting } from '@/services/formattingService'
import { useNavigation } from '@/composables/useNavigation'
import { usePreferences } from '@/composables/usePreferences'
import RecurringCalendar from './RecurringCalendar.vue'

const { t } = useI18n()
const message = useMessage()
const { formatCurrency } = useFormatting()
const { recurringTab } = useNavigation()
const { preferences } = usePreferences()
const repo = createRecurringRepo()
const service = createRecurringService()

const patterns = ref<RecurringPattern[]>([])
const candidates = ref<RecurringCandidate[]>([])
const loading = ref(true)

// ── Edit Modal State ──
const showEditModal = ref(false)
const editingPattern = ref<any>(null)
const frequencies = [
  { label: t('recurring.frequencies.weekly'), value: 'weekly' },
  { label: t('recurring.frequencies.biweekly'), value: 'biweekly' },
  { label: t('recurring.frequencies.monthly'), value: 'monthly' },
  { label: t('recurring.frequencies.quarterly'), value: 'quarterly' },
  { label: t('recurring.frequencies.annual'), value: 'annual' }
]

async function loadData() {
  loading.value = true
  try {
    const [p, c] = await Promise.all([
      repo.listPatterns(),
      repo.listCandidates()
    ])
    patterns.value = p
    candidates.value = c
  } catch (e) {
    console.error(e)
    message.error('Failed to load recurring data')
  } finally {
    loading.value = false
  }
}

async function handleRunDiscovery() {
  loading.value = true
  try {
    await service.detectPatterns()
    await loadData()
    message.success('Discovery scan complete!')
  } catch (e) {
    message.error('Discovery failed')
  } finally {
    loading.value = false
  }
}

async function handleApprove(c: RecurringCandidate) {
  try {
    const nextDate = service.calculateNextOccurrence(c.last_date, c.frequency)
    await repo.createPattern({
      payee: c.payee,
      amount_cents: c.amount_cents,
      frequency: c.frequency,
      last_date: c.last_date,
      next_date: nextDate,
    })
    await repo.ignoreCandidate(c.id)
    await loadData()
    message.success(`Confirmed subscription for ${c.payee}`)
  } catch (e) {
    message.error('Failed to approve')
  }
}

function openEdit(row: RecurringPattern) {
  editingPattern.value = { ...row }
  showEditModal.value = true
}

async function handleSaveEdit() {
  if (!editingPattern.value) return
  try {
    await repo.updatePattern(editingPattern.value.id, {
      payee: editingPattern.value.payee,
      amount_cents: editingPattern.value.amount_cents,
      frequency: editingPattern.value.frequency,
      next_date: editingPattern.value.next_date,
      is_active: editingPattern.value.is_active
    })
    showEditModal.value = false
    await loadData()
    message.success('Pattern updated')
  } catch (e) {
    message.error('Update failed')
  }
}

async function handleIgnore(id: string) {
  await repo.ignoreCandidate(id)
  await loadData()
}

async function handleDeletePattern(id: string) {
  await repo.deletePattern(id)
  await loadData()
}

const patternColumns = computed<DataTableColumns<RecurringPattern>>(() => [
  { title: t('recurring.form.payee'), key: 'payee', sorter: 'default' },
  { title: t('recurring.form.frequency'), key: 'frequency', render: (row) => t(`recurring.frequencies.${row.frequency}`) },
  { 
    title: t('recurring.form.amount'), 
    key: 'amount_cents', 
    align: 'right',
    render: (row) => h('span', { style: { fontWeight: 'bold' } }, formatCurrency(row.amount_cents / 100))
  },
  { title: t('recurring.form.next_date'), key: 'next_date' },
  {
    title: '',
    key: 'actions',
    width: 100,
    render: (row) => h(NSpace, null, {
      default: () => [
        h(NButton, {
          size: 'small', quaternary: true,
          onClick: () => openEdit(row)
        }, { default: () => h(NIcon, null, { default: () => h(CreateOutline) }) }),
        h(NButton, {
          size: 'small', quaternary: true, type: 'error',
          onClick: () => handleDeletePattern(row.id)
        }, { default: () => h(NIcon, null, { default: () => h(TrashOutline) }) })
      ]
    })
  }
])

const candidateColumns = computed<DataTableColumns<RecurringCandidate>>(() => [
  { title: t('recurring.form.payee'), key: 'payee' },
  { title: t('recurring.form.frequency'), key: 'frequency', render: (row) => t(`recurring.frequencies.${row.frequency}`) },
  { 
    title: t('recurring.form.amount'), 
    key: 'amount_cents', 
    align: 'right',
    render: (row) => h('span', { style: { fontWeight: 'bold' } }, formatCurrency(row.amount_cents / 100))
  },
  { 
    title: t('recurring.confidence_score', { pct: 0 }), 
    key: 'confidence',
    render: (row) => h(NTag, { size: 'small', type: row.confidence > 0.8 ? 'success' : 'warning' }, { default: () => `${Math.round(row.confidence * 100)}%` })
  },
  {
    title: '',
    key: 'actions',
    width: 150,
    render: (row) => h(NSpace, null, {
      default: () => [
        h(NButton, {
          size: 'small', type: 'primary',
          onClick: () => handleApprove(row)
        }, { default: () => t('recurring.approve_btn') }),
        h(NButton, {
          size: 'small', quaternary: true,
          onClick: () => handleIgnore(row.id)
        }, { default: () => h(NIcon, null, { default: () => h(BanOutline) }) })
      ]
    })
  }
])

onMounted(loadData)
</script>

<template>
  <div class="recurring-page">
    <div class="page-header">
      <div class="header-left">
        <NText tag="h1" class="page-title">{{ t('recurring.title') }}</NText>
        <NText depth="3" class="page-subtitle">{{ t('recurring.subtitle') }}</NText>
      </div>
      <NButton type="primary" size="small" :loading="loading" @click="handleRunDiscovery">
        <template #icon><NIcon><FlashOutline /></NIcon></template>
        {{ t('recurring.discovery_tab') }}
      </NButton>
    </div>

    <div class="page-content">
      <NTabs v-model:value="recurringTab" type="line" animated>
        <NTabPane name="active" :tab="t('recurring.patterns_tab')">
          <NCard :bordered="false" class="main-card">
            <NDataTable 
              :loading="loading"
              :columns="patternColumns"
              :data="patterns"
              size="small"
              :pagination="{ pageSize: 15 }"
            />
            <div v-if="patterns.length === 0 && !loading" class="empty-state">
               <NEmpty :description="t('recurring.empty_patterns')" />
            </div>
          </NCard>
        </NTabPane>
        
        <NTabPane name="discovery" :tab="t('recurring.discovery_tab')">
          <NCard :bordered="false" class="main-card">
            <div v-if="candidates.length > 0" class="discovery-header">
               <NAlert type="info" :show-icon="true" class="discovery-alert">
                  {{ t('recurring.discovery_hint', { count: candidates.length }) }}
               </NAlert>
            </div>
            
            <NDataTable 
              :loading="loading"
              :columns="candidateColumns"
              :data="candidates"
              size="small"
            />
            
            <div v-if="candidates.length === 0 && !loading" class="empty-state">
               <NEmpty :description="t('recurring.empty_discovery')" />
            </div>
          </NCard>
        </NTabPane>

        <NTabPane name="calendar" :tab="t('recurring.calendar_tab')">
          <NCard :bordered="false" class="main-card">
            <RecurringCalendar :patterns="patterns" />
          </NCard>
        </NTabPane>
      </NTabs>
    </div>

    <!-- Edit Modal -->
    <NModal
      v-model:show="showEditModal"
      preset="card"
      :title="t('recurring.form.save')"
      style="width: 500px; max-width: 90vw"
    >
      <NForm v-if="editingPattern" label-placement="left" label-width="120">
        <NFormItem :label="t('recurring.form.payee')">
          <NInput v-model:value="editingPattern.payee" />
        </NFormItem>
        <NFormItem :label="t('recurring.form.amount')">
          <NInputNumber v-model:value="editingPattern.amount_cents" :show-button="false">
             <template #prefix>{{ preferences.currency }}</template>
          </NInputNumber>
          <NText depth="3" style="margin-left: 8px">cents</NText>
        </NFormItem>
        <NFormItem :label="t('recurring.form.frequency')">
          <NSelect v-model:value="editingPattern.frequency" :options="frequencies" />
        </NFormItem>
        <NFormItem :label="t('recurring.form.next_date')">
          <NDatePicker 
            v-model:formatted-value="editingPattern.next_date" 
            value-format="yyyy-MM-dd"
            type="date" 
            style="width: 100%"
          />
        </NFormItem>
        <NSpace justify="end" style="margin-top: 24px">
          <NButton @click="showEditModal = false">{{ t('common.cancel') || 'Cancel' }}</NButton>
          <NButton type="primary" @click="handleSaveEdit">{{ t('recurring.form.save') }}</NButton>
        </NSpace>
      </NForm>
    </NModal>
  </div>
</template>

<style scoped>
.recurring-page {
  padding: 24px;
  display: flex;
  flex-direction: column;
  height: 100vh;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 24px;
}

.page-title {
  margin: 0;
  font-size: 24px;
  font-weight: 800;
}

.page-subtitle {
  font-size: 0.9rem;
}

.page-content {
  flex: 1;
  overflow-y: auto;
}

.main-card {
  border-radius: 16px;
}

.discovery-header {
  margin-bottom: 16px;
}

.discovery-alert {
  border-radius: 12px;
}

.empty-state {
  padding: 80px 0;
}
</style>
