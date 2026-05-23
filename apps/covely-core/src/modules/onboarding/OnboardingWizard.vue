<script setup lang="ts">
import { ref } from 'vue'
import {
  NModal,
  NCard,
  NSteps,
  NStep,
  NButton,
  NSpace,
  NForm,
  NFormItem,
  NInput,
  NSelect,
  NInputNumber,
  NSwitch,
  NH2,
  NH3,
  NText,
  NResult,
  NAlert
} from 'naive-ui'
import { usePreferences } from '@/composables/usePreferences'
import { createAccountsRepo, type AccountType } from '@/modules/accounts/accountsRepo'
import { useNavigation } from '@/composables/useNavigation'
import { useAccountRefresh } from '@/composables/useAccountRefresh'
import { useDataService } from '@/services/dataService'

defineProps<{
  show: boolean
}>()

const emit = defineEmits<{
  'update:show': [boolean]
  'complete': []
}>()

const { setPreference } = usePreferences()
const { setActiveTab, triggerCsvImport, triggerWealthSetup } = useNavigation()
const { triggerAccountRefresh } = useAccountRefresh()
const dataService = useDataService()

const currentStep = ref(0)
const isLoading = ref(false)

// ── Step 1: Regional Settings ──────────────────────────────────────────────
const regionalForm = ref({
  user_name: '',
  currency: 'AUD',
  date_format: 'dd/MM/yyyy'
})

const currencyOptions = [
  { label: 'AUD - Australian Dollar', value: 'AUD' },
  { label: 'USD - US Dollar', value: 'USD' },
  { label: 'GBP - British Pound', value: 'GBP' },
  { label: 'EUR - Euro', value: 'EUR' },
  { label: 'NZD - NZ Dollar', value: 'NZD' }
]

const dateFormatOptions = [
  { label: 'DD/MM/YYYY (e.g. 31/12/2026)', value: 'dd/MM/yyyy' },
  { label: 'MM/DD/YYYY (e.g. 12/31/2026)', value: 'MM/dd/yyyy' },
  { label: 'YYYY-MM-DD (e.g. 2026-12-31)', value: 'yyyy-MM-dd' }
]

// ── Step 2: First Account ──────────────────────────────────────────────────
const accountForm = ref({
  name: 'Everyday Spending',
  type: 'checking' as AccountType,
  balance: 0
})

const accountTypeOptions = [
  { label: 'Checking / Transaction', value: 'checking' },
  { label: 'Savings', value: 'savings' },
  { label: 'Credit Card', value: 'credit_card' },
  { label: 'Cash', value: 'cash' },
  { label: 'Investment', value: 'investment' }
]

// ── Step 3: Next Steps ─────────────────────────────────────────────────────
const importNow = ref(false)
const enableWealth = ref(false)

// ── Logic ──────────────────────────────────────────────────────────────────

async function handleFinish() {
  isLoading.value = true
  try {
    // 1. Save preferences
    await setPreference('user_name', regionalForm.value.user_name.trim() || 'User')
    await setPreference('currency', regionalForm.value.currency)
    await setPreference('date_format', regionalForm.value.date_format)
    
    // 2. Create first account
    const accountsRepo = createAccountsRepo()
    await accountsRepo.create({
      name: accountForm.value.name,
      type: accountForm.value.type,
      classification: ['credit_card', 'loan'].includes(accountForm.value.type) ? 'liability' : 'asset',
      currency_code: regionalForm.value.currency,
      opening_balance: accountForm.value.balance.toFixed(4),
      opening_balance_date: new Date().toISOString().split('T')[0]
    })
    triggerAccountRefresh()

    // 3. Set triggers
    if (importNow.value) {
      triggerCsvImport.value = true
      setActiveTab('transactions')
    } else if (enableWealth.value) {
      triggerWealthSetup.value = true
      setActiveTab('wealth')
    }

    // 4. Mark onboarding as complete
    await setPreference('onboarding_completed', 'true')
    
    emit('complete')
    emit('update:show', false)
  } catch (e) {
    console.error('Onboarding failed', e)
  } finally {
    isLoading.value = false
  }
}

async function handleTryDemo() {
  isLoading.value = true
  try {
    await dataService.seedDemoData()
    await setPreference('onboarding_completed', 'true')
    emit('complete')
    emit('update:show', false)
    window.location.reload()
  } catch (e) {
    console.error('Demo seeding failed', e)
  } finally {
    isLoading.value = false
  }
}

function next() {
  currentStep.value++
}

function prev() {
  currentStep.value--
}
</script>

<template>
  <NModal
    :show="show"
    :mask-closable="false"
    preset="card"
    style="width: 600px; max-width: 95vw;"
    :closable="false"
  >
    <template #header>
      <div style="text-align: center; width: 100%">
        <NH2 style="margin: 0">Welcome to Covely Finance</NH2>
        <NText depth="3">Let's get you set up in less than a minute</NText>
      </div>
    </template>

    <NSteps :current="currentStep === 0 ? 1 : currentStep" style="margin-bottom: 32px">
      <NStep title="Regional" />
      <NStep title="First Account" />
      <NStep title="Quick Start" />
    </NSteps>

    <!-- STEP 0: WELCOME SPLIT -->
    <div v-if="currentStep === 0">
      <NSpace vertical :size="24">
        <NCard hoverable style="cursor: pointer; border: 2px solid transparent; transition: border-color 0.2s" @click="next">
          <NSpace align="center" :size="20">
            <div style="font-size: 2.5rem;">🏦</div>
            <div>
              <NH3 style="margin: 0">Start with my real data</NH3>
              <NText depth="3">Set up your accounts and import your own CSV transactions.</NText>
            </div>
          </NSpace>
        </NCard>

        <NCard hoverable style="cursor: pointer; border: 2px solid transparent; transition: border-color 0.2s" @click="handleTryDemo">
          <NSpace align="center" :size="20">
            <div style="font-size: 2.5rem;">✨</div>
            <div>
              <NH3 style="margin: 0">Explore with Demo Data</NH3>
              <NText depth="3">Instantly populate the app with fake transactions to see all features in action.</NText>
            </div>
          </NSpace>
        </NCard>
      </NSpace>
      
      <NSpace justify="center" style="margin-top: 24px">
        <NButton v-if="isLoading" loading quaternary>Preparing demo environment...</NButton>
      </NSpace>
    </div>

    <!-- STEP 1: REGIONAL -->
    <div v-if="currentStep === 1">
      <NForm label-placement="top">
        <NFormItem label="What should we call you?">
          <NInput v-model:value="regionalForm.user_name" placeholder="Enter your name" />
        </NFormItem>
        <NFormItem label="What is your base currency?">
          <NSelect v-model:value="regionalForm.currency" :options="currencyOptions" />
        </NFormItem>
        <NFormItem label="How do you prefer to see dates?">
          <NSelect v-model:value="regionalForm.date_format" :options="dateFormatOptions" />
        </NFormItem>
      </NForm>
      <NSpace justify="space-between" align="center" style="margin-top: 24px">
        <NButton @click="prev">Back</NButton>
        <NButton type="primary" @click="next">Continue</NButton>
      </NSpace>
    </div>

    <!-- STEP 2: ACCOUNT -->
    <div v-if="currentStep === 2">
      <NAlert type="info" style="margin-bottom: 16px">
        Every financial journey starts with one account. Let's create yours now.
      </NAlert>
      <NForm label-placement="top">
        <NFormItem label="Account Name" required>
          <NInput v-model:value="accountForm.name" placeholder="e.g. Everyday Spending" />
        </NFormItem>
        <NFormItem label="Account Type">
          <NSelect v-model:value="accountForm.type" :options="accountTypeOptions" />
        </NFormItem>
        <NFormItem label="Starting Balance">
          <NInputNumber 
            v-model:value="accountForm.balance" 
            placeholder="0.00" 
            style="width: 100%"
            :precision="2"
          />
        </NFormItem>
      </NForm>
      <NSpace justify="end" style="margin-top: 24px">
        <NButton @click="prev">Back</NButton>
        <NButton type="primary" :disabled="!accountForm.name" @click="next">Continue</NButton>
      </NSpace>
    </div>

    <!-- STEP 3: QUICK START -->
    <div v-if="currentStep === 3">
      <NSpace vertical size="large">
        <NCard embedded size="small">
          <NSpace justify="space-between" align="center">
            <div>
              <NText strong>Import Historical Data</NText><br/>
              <NText depth="3">Jump straight to importing your CSV/QIF files.</NText>
            </div>
            <NSwitch v-model:value="importNow" />
          </NSpace>
        </NCard>

        <NCard embedded size="small">
          <NSpace justify="space-between" align="center">
            <div>
              <NText strong>Track Investments</NText><br/>
              <NText depth="3">Enable wealth tracking for stocks and assets.</NText>
            </div>
            <NSwitch v-model:value="enableWealth" />
          </NSpace>
        </NCard>

        <NResult
          status="success"
          title="Ready to go!"
          description="We'll set everything up for you once you click Finish."
          size="small"
        />
      </NSpace>

      <NSpace justify="end" style="margin-top: 32px">
        <NButton :disabled="isLoading" @click="prev">Back</NButton>
        <NButton type="primary" :loading="isLoading" @click="handleFinish">Finish Setup</NButton>
      </NSpace>
    </div>
  </NModal>
</template>
