<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { 
  NSpace, NCard, NForm, NFormItem, NSelect, NInputNumber, 
  NButton, NIcon, NText, NDivider, NList, NListItem, NGrid, NGridItem,
  useMessage 
} from 'naive-ui'
import { AddCircleOutline, TrashOutline, SaveOutline } from '@vicons/ionicons5'
import { usePreferences } from '@/composables/usePreferences'

const message = useMessage()
const { baseCurrency, exchangeRates, setPreference } = usePreferences()

const localBaseCurrency = ref(baseCurrency.value)
const customRates = ref<{ currency: string; rate: number }[]>([])

// Common currencies for the dropdown
const currencyOptions = [
  { label: 'AUD - Australian Dollar', value: 'AUD' },
  { label: 'USD - US Dollar', value: 'USD' },
  { label: 'EUR - Euro', value: 'EUR' },
  { label: 'GBP - British Pound', value: 'GBP' },
  { label: 'CAD - Canadian Dollar', value: 'CAD' },
  { label: 'JPY - Japanese Yen', value: 'JPY' },
  { label: 'CNY - Chinese Yuan', value: 'CNY' },
  { label: 'NZD - NZ Dollar', value: 'NZD' },
]

onMounted(() => {
  // Sync local state
  localBaseCurrency.value = baseCurrency.value
  
  // Convert Record<string, number> to array for easy editing
  const rates = exchangeRates.value || {}
  customRates.value = Object.entries(rates).map(([currency, rate]) => ({
    currency,
    rate
  }))
})

async function handleSaveBase() {
  try {
    await setPreference('base_currency', localBaseCurrency.value)
    message.success(`Base currency set to ${localBaseCurrency.value}`)
  } catch (e) {
    message.error('Failed to save base currency')
  }
}

async function handleSaveRates() {
  try {
    const rateMap: Record<string, number> = {}
    customRates.value.forEach(r => {
      if (r.currency) {
        rateMap[r.currency] = r.rate
      }
    })
    await setPreference('exchange_rates', JSON.stringify(rateMap))
    message.success('Exchange rates saved')
  } catch (e) {
    message.error('Failed to save exchange rates')
  }
}

function addRateRow() {
  customRates.value.push({ currency: '', rate: 1.0 })
}

function removeRateRow(index: number) {
  customRates.value.splice(index, 1)
}

const canSaveRates = computed(() => {
  return customRates.value.every(r => r.currency && r.rate > 0)
})
</script>

<template>
  <div class="currency-settings">
    <NSpace vertical size="large">
      <!-- Base Currency Section -->
      <NCard title="Global Base Currency" size="medium">
        <template #header-extra>
          <NButton type="primary" size="small" @click="handleSaveBase">
            <template #icon><NIcon><SaveOutline /></NIcon></template>
            Save Base
          </NButton>
        </template>
        
        <NText depth="3" class="section-desc">
          Your net worth and reports will be aggregated into this currency using the rates defined below.
        </NText>
        
        <NForm inline style="margin-top: 16px">
          <NFormItem label="Base Currency">
            <NSelect 
              v-model:value="localBaseCurrency" 
              :options="currencyOptions" 
              style="width: 240px"
              filterable
              tag
            />
          </NFormItem>
        </NForm>
      </NCard>

      <!-- Manual Exchange Rates Section -->
      <NCard title="Manual Exchange Rates" size="medium">
        <template #header-extra>
          <NSpace>
            <NButton secondary size="small" @click="addRateRow">
              <template #icon><NIcon><AddCircleOutline /></NIcon></template>
              Add Rate
            </NButton>
            <NButton 
              type="primary" 
              size="small" 
              :disabled="!canSaveRates"
              @click="handleSaveRates"
            >
              <template #icon><NIcon><SaveOutline /></NIcon></template>
              Save Rates
            </NButton>
          </NSpace>
        </template>

        <NText depth="3" class="section-desc">
          Define conversion rates relative to your base currency <strong>(1 {{ localBaseCurrency }} = ? Other)</strong>.
          We currently use manual rates to ensure stability in your historical reports.
        </NText>

        <NDivider />

        <div v-if="customRates.length === 0" class="empty-rates">
          <NText depth="3">No custom exchange rates defined. Using 1:1 default for all currencies.</NText>
        </div>

        <NList v-else hoverable clickable>
          <NListItem v-for="(rate, index) in customRates" :key="index">
            <NGrid :cols="24" :x-gap="12" align="center">
              <NGridItem :span="8">
                <NSelect 
                  v-model:value="rate.currency" 
                  :options="currencyOptions" 
                  placeholder="Currency"
                  filterable
                  tag
                />
              </NGridItem>
              <NGridItem :span="12">
                <NInputNumber 
                  v-model:value="rate.rate" 
                  :min="0.0001" 
                  :precision="6"
                  placeholder="Rate"
                  style="width: 100%"
                >
                  <template #prefix>
                    <NText depth="3">1 {{ localBaseCurrency }} = </NText>
                  </template>
                  <template #suffix>
                    <NText depth="3">{{ rate.currency || '???' }}</NText>
                  </template>
                </NInputNumber>
              </NGridItem>
              <NGridItem :span="4" style="text-align: right">
                <NButton text type="error" @click="removeRateRow(index)">
                  <template #icon><NIcon><TrashOutline /></NIcon></template>
                </NButton>
              </NGridItem>
            </NGrid>
          </NListItem>
        </NList>
      </NCard>
    </NSpace>
  </div>
</template>

<style scoped>
.currency-settings {
  max-width: 800px;
}

.section-desc {
  display: block;
  margin-bottom: 8px;
  font-size: 0.9rem;
}

.empty-rates {
  padding: 24px;
  text-align: center;
  border: 1px dashed #efeff5;
  border-radius: 8px;
}

:deep(.n-list) {
  background: transparent;
}
</style>
