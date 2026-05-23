<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { NCard, NIcon, NButton, NEmpty } from 'naive-ui'
import { CalendarOutline, ChevronForwardOutline, AlertCircleOutline } from '@vicons/ionicons5'
import { useI18n } from 'vue-i18n'
import { createRecurringService, type UpcomingBill } from '@/services/recurringService'
import { useFormatting } from '@/services/formattingService'
import { useNavigation } from '@/composables/useNavigation'

const { t } = useI18n()
const { formatCurrency } = useFormatting()
const { setActiveTab } = useNavigation()
const recurringService = createRecurringService()

const upcomingBills = ref<UpcomingBill[]>([])
const loading = ref(true)

async function loadBills() {
  loading.value = true
  try {
    upcomingBills.value = await recurringService.getUpcomingBills(30)
  } catch (e) {
    console.error('Failed to load upcoming bills', e)
  } finally {
    loading.value = false
  }
}

function getDueLabel(bill: UpcomingBill) {
  if (bill.daysUntil === 0) return t('recurring.due_today')
  if (bill.daysUntil < 0) return t('recurring.overdue')
  return t('recurring.due_in_days', { count: bill.daysUntil })
}

function getDueColor(bill: UpcomingBill) {
  if (bill.daysUntil < 0) return '#d03050'
  if (bill.daysUntil <= 3) return '#f0a020'
  return '#8c8fa8'
}

onMounted(loadBills)
</script>

<template>
  <div class="upcoming-bills-widget">
    <div class="section-header">
      <h3 class="section-title">{{ t('recurring.upcoming_bills') }}</h3>
      <div style="display: flex; gap: 8px">
        <NButton size="tiny" quaternary type="primary" :title="t('recurring.calendar_tab')" @click="setActiveTab('recurring', 'calendar')">
          <template #icon><NIcon><CalendarOutline /></NIcon></template>
        </NButton>
        <NButton size="tiny" quaternary type="primary" @click="setActiveTab('recurring', 'active')">
          <template #icon><NIcon><ChevronForwardOutline /></NIcon></template>
        </NButton>
      </div>
    </div>

    <NCard size="small" class="bills-card">
      <div v-if="upcomingBills.length > 0" class="bills-list">
        <div v-for="bill in upcomingBills" :key="bill.id" class="bill-item">
          <div class="bill-icon" :style="{ backgroundColor: bill.isOverdue ? '#fdf2f2' : '#f8fafc' }">
             <NIcon :color="bill.isOverdue ? '#d03050' : '#10b981'"><CalendarOutline /></NIcon>
          </div>
          <div class="bill-info">
            <div class="bill-payee">{{ bill.payee }}</div>
            <div class="bill-meta" :style="{ color: getDueColor(bill) }">
              <NIcon v-if="bill.isOverdue" size="12" style="margin-right: 4px"><AlertCircleOutline /></NIcon>
              {{ getDueLabel(bill) }} • {{ bill.next_date }}
            </div>
          </div>
          <div class="bill-amount">
            {{ formatCurrency(bill.amount_cents / 100) }}
          </div>
        </div>
      </div>
      <NEmpty v-else :description="t('recurring.empty_patterns')" size="small">
        <template #extra>
          <NButton size="small" @click="setActiveTab('recurring')">
            {{ t('recurring.discovery_tab') }}
          </NButton>
        </template>
      </NEmpty>
    </NCard>
  </div>
</template>

<style scoped>
.upcoming-bills-widget {
  margin-bottom: 24px;
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.section-title {
  font-size: 0.85rem;
  font-weight: 700;
  color: #1a1a2e;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  margin: 0;
}

:global(.dark) .section-title {
  color: #ffffff;
}

.bills-card {
  border-radius: 16px;
  box-shadow: 0 1px 3px rgba(0,0,0,0.05);
  transition: background 0.3s ease, border-color 0.3s ease;
}

:global(.dark) .bills-card {
  background: #18181c;
  border-color: #2d2d30;
}

.bills-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  max-height: 320px;
  overflow-y: auto;
  padding-right: 4px; /* Space for scrollbar */
}

/* Custom scrollbar for webkit browsers */
.bills-list::-webkit-scrollbar {
  width: 4px;
}
.bills-list::-webkit-scrollbar-track {
  background: transparent;
}
.bills-list::-webkit-scrollbar-thumb {
  background: #e2e8f0;
  border-radius: 4px;
}
:global(.dark) .bills-list::-webkit-scrollbar-thumb {
  background: #3f3f46;
}

.bill-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 4px 0;
}

.bill-icon {
  width: 36px;
  height: 36px;
  border-radius: 10px;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.bill-info {
  flex-grow: 1;
  min-width: 0;
}

.bill-payee {
  font-size: 0.9rem;
  font-weight: 600;
  color: #1a1a2e;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

:global(.dark) .bill-payee {
  color: #e4e4e7;
}

.bill-meta {
  font-size: 0.75rem;
  font-weight: 500;
  display: flex;
  align-items: center;
}

.bill-amount {
  font-size: 0.95rem;
  font-weight: 700;
  color: #1a1a2e;
}

:global(.dark) .bill-amount {
  color: #ffffff;
}
</style>
