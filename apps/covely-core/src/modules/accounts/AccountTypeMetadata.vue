<script setup lang="ts">
import type { AccountType } from './accountsRepo'

import { usePreferences } from '@/composables/usePreferences'

const props = defineProps<{
  type: AccountType
  notes: string | null
}>()

const { isDark } = usePreferences()

interface MetaField {
  label: string
  hint: string
}

// Type-specific guidance fields
const typeMetadata: Partial<Record<AccountType, MetaField[]>> = {
  property: [
    { label: 'Property Address', hint: 'Full address' },
    { label: 'Purchase Price', hint: 'What you paid (e.g. $620,000)' },
    { label: 'Purchase Date', hint: 'Settlement date' },
    { label: 'Estimated Value', hint: 'Current market estimate' },
    { label: 'Property Type', hint: 'House, unit, land, etc.' },
  ],
  investment: [
    { label: 'Platform / Broker', hint: 'e.g. CommSec, Stake, Vanguard' },
    { label: 'Strategy / Focus', hint: 'e.g. ETF index, growth equities' },
    { label: 'Risk Profile', hint: 'Conservative, balanced, aggressive' },
  ],
  credit_card: [
    { label: 'Credit Limit', hint: 'Maximum credit allowed' },
    { label: 'Statement Closing Day', hint: 'Day of month statements close' },
    { label: 'Annual Fee', hint: 'Yearly fee if applicable' },
  ],
  crypto: [
    { label: 'Platform / Exchange', hint: 'e.g. Binance, Coinbase, Ledger' },
    { label: 'Wallet Address', hint: 'Public key or wallet ID' },
    { label: 'Asset Type', hint: 'BTC, ETH, SOL, etc.' },
    { label: 'Security Type', hint: 'Cold storage, hot wallet, exchange' },
  ],
  vehicle: [
    { label: 'Make / Model', hint: 'e.g. Tesla Model 3, Toyota Corolla' },
    { label: 'Year', hint: 'Manufacture year (e.g. 2022)' },
    { label: 'Registration / VIN', hint: 'Identifying numbers' },
    { label: 'Odometer', hint: 'Mileage at opening date' },
  ],
  other: [
    { label: 'Asset/Liability Description', hint: 'What is this specifically?' },
    { label: 'Reference Number', hint: 'Policy #, serial #, or contract ID' },
    { label: 'Valuation Source', hint: 'Where is this value from?' },
  ],
}

const relevantFields = typeMetadata[props.type] ?? []
const hasRelevantFields = relevantFields.length > 0

function formatTypeName(type: AccountType): string {
  return type.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase())
}
</script>

<template>
  <div class="type-metadata" :class="{ 'dark': isDark }">
    <div class="section-label">{{ formatTypeName(type) }} Details</div>

    <div v-if="hasRelevantFields" class="hints-block" :class="{ 'dark': isDark }">
      <p class="hints-intro" :class="{ 'dark': isDark }">
        For <strong>{{ formatTypeName(type) }}</strong> accounts, you may want to include these details in the notes below:
      </p>
      <ul class="hints-list">
        <li v-for="field in relevantFields" :key="field.label">
          <span class="field-label" :class="{ 'dark': isDark }">{{ field.label }}</span>
          <span class="field-hint"> — {{ field.hint }}</span>
        </li>
      </ul>
    </div>

    <div class="notes-box" :class="{ 'dark': isDark }">
      <div v-if="notes" class="notes-content" :class="{ 'dark': isDark }">{{ notes }}</div>
      <div v-else class="notes-empty">No notes recorded for this account.</div>
    </div>
  </div>
</template>

<style scoped>
.type-metadata {
  background: #ffffff;
  border: 1px solid #e8e8ee;
  border-radius: 12px;
  padding: 18px 20px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
  transition: all 0.2s ease;
}

.type-metadata.dark {
  background: #18181c;
  border-color: #2d2d30;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
}

.section-label {
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #8c8fa8;
  margin-bottom: 12px;
}

.hints-block {
  background: #f8f9ff;
  border: 1px solid #e8ecff;
  border-radius: 8px;
  padding: 12px 14px;
  margin-bottom: 12px;
  transition: all 0.2s ease;
}

.hints-block.dark {
  background: rgba(99, 102, 241, 0.1);
  border-color: rgba(99, 102, 241, 0.2);
}

.hints-intro {
  margin: 0 0 8px;
  font-size: 0.82rem;
  color: #555;
}

.hints-intro.dark {
  color: #9cb3ff;
}

.hints-list {
  margin: 0;
  padding-left: 18px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.hints-list li {
  font-size: 0.8rem;
  color: #666;
}

.field-label {
  font-weight: 600;
  color: #444;
}

.field-label.dark {
  color: #ccc;
}

.field-hint {
  color: #9ca3af;
}

.notes-box {
  border: 1px solid #e8e8ee;
  border-radius: 8px;
  padding: 12px 14px;
  min-height: 64px;
  transition: border-color 0.2s;
}

.notes-box.dark {
  border-color: #2d2d30;
  background: #101014;
}

.notes-content {
  font-size: 0.85rem;
  color: #333;
  white-space: pre-wrap;
  line-height: 1.6;
}

.notes-content.dark {
  color: #eee;
}

.notes-empty {
  font-size: 0.82rem;
  color: #9ca3af;
  font-style: italic;
}
</style>
