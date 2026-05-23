<script setup lang="ts">
import { ref, computed } from 'vue'
import { NCalendar, NTag, NSpace } from 'naive-ui'
import { startOfMonth, endOfMonth, subMonths, addMonths, format, isBefore, isAfter } from 'date-fns'
import type { RecurringPattern } from './recurringRepo'
import { useFormatting } from '@/services/formattingService'

const props = defineProps<{
  patterns: RecurringPattern[]
}>()

const { formatCurrency } = useFormatting()

const calendarValue = ref(Date.now())

interface Occurrence {
  date: string
  pattern: RecurringPattern
  isBill: boolean
}

// Compute occurrences for a rolling window of 3 months around the current calendar value
const occurrencesMap = computed(() => {
  const map: Record<string, Occurrence[]> = {}
  
  if (!props.patterns.length) return map

  const centerDate = new Date(calendarValue.value)
  const windowStart = startOfMonth(subMonths(centerDate, 1))
  const windowEnd = endOfMonth(addMonths(centerDate, 1))

  const nextOccurrence = (date: Date, freq: string): Date => {
    const nd = new Date(date)
    if (freq === 'weekly') nd.setDate(nd.getDate() + 7)
    else if (freq === 'biweekly') nd.setDate(nd.getDate() + 14)
    else if (freq === 'monthly') nd.setMonth(nd.getMonth() + 1)
    else if (freq === 'quarterly') nd.setMonth(nd.getMonth() + 3)
    else if (freq === 'annual') nd.setFullYear(nd.getFullYear() + 1)
    return nd
  }

  const prevOccurrence = (date: Date, freq: string): Date => {
    const pd = new Date(date)
    if (freq === 'weekly') pd.setDate(pd.getDate() - 7)
    else if (freq === 'biweekly') pd.setDate(pd.getDate() - 14)
    else if (freq === 'monthly') pd.setMonth(pd.getMonth() - 1)
    else if (freq === 'quarterly') pd.setMonth(pd.getMonth() - 3)
    else if (freq === 'annual') pd.setFullYear(pd.getFullYear() - 1)
    return pd
  }

  for (const pattern of props.patterns) {
    if (!pattern.is_active) continue
    
    const isBill = pattern.amount_cents < 0

    // Project forwards from last_date
    let current = new Date(pattern.last_date)
    while (isBefore(current, windowEnd) || current.getTime() === windowEnd.getTime()) {
      if (isAfter(current, windowStart) || current.getTime() === windowStart.getTime()) {
        const dateStr = format(current, 'yyyy-MM-dd')
        if (!map[dateStr]) map[dateStr] = []
        map[dateStr].push({ date: dateStr, pattern, isBill })
      }
      current = nextOccurrence(current, pattern.frequency)
    }

    // Project backwards from last_date (excluding last_date itself to avoid duplicates)
    let past = prevOccurrence(new Date(pattern.last_date), pattern.frequency)
    while (isAfter(past, windowStart) || past.getTime() === windowStart.getTime()) {
      if (isBefore(past, windowEnd) || past.getTime() === windowEnd.getTime()) {
        const dateStr = format(past, 'yyyy-MM-dd')
        if (!map[dateStr]) map[dateStr] = []
        map[dateStr].push({ date: dateStr, pattern, isBill })
      }
      past = prevOccurrence(past, pattern.frequency)
    }
  }

  return map
})

function getOccurrencesForDate(year: number, month: number, date: number): Occurrence[] {
  // month is 1-12
  const d = new Date(year, month - 1, date)
  const dateStr = format(d, 'yyyy-MM-dd')
  return occurrencesMap.value[dateStr] || []
}
</script>

<template>
  <div class="recurring-calendar-container">
    <NCalendar v-model:value="calendarValue">
      <template #default="{ year, month, date }">
        <NSpace vertical :size="4" class="calendar-events">
          <NTag
            v-for="(occ, idx) in getOccurrencesForDate(year, month, date)"
            :key="`${occ.pattern.id}-${idx}`"
            :type="occ.isBill ? 'error' : 'success'"
            size="small"
            class="event-tag"
            :bordered="false"
          >
            <div class="event-content">
              <span class="payee-name">{{ occ.pattern.payee }}</span>
              <span class="amount">{{ formatCurrency(Math.abs(occ.pattern.amount_cents) / 100) }}</span>
            </div>
          </NTag>
        </NSpace>
      </template>
    </NCalendar>
  </div>
</template>

<style scoped>
.recurring-calendar-container {
  min-height: 600px;
}
.calendar-events {
  margin-top: 4px;
}
.event-tag {
  width: 100%;
  justify-content: flex-start;
  overflow: hidden;
}
.event-content {
  display: flex;
  justify-content: space-between;
  width: 100%;
  gap: 8px;
}
.payee-name {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  flex: 1;
}
.amount {
  font-weight: 600;
  white-space: nowrap;
}
</style>
