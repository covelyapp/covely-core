<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import type { Account, CreateAccountInput, UpdateAccountInput } from './accountsRepo'
import {
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NSelect,
  NDatePicker,
  NButton,
  NSpace,
  NH3,
  NDivider,
  type FormRules,
  type FormItemRule,
  type FormInst,
} from 'naive-ui'

import { usePreferences } from '@/composables/usePreferences'

const { t } = useI18n()
const props = defineProps<{
  editingAccount: Account | null
}>()

const emit = defineEmits<{
  submit: [data: CreateAccountInput | UpdateAccountInput]
  cancel: []
}>()

const { preferences } = usePreferences()

// ── Options ────────────────────────────────────────────────────────────────
const typeOptions = computed(() => [
  { label: t('accounts.types.checking'), value: 'checking' },
  { label: t('accounts.types.savings'), value: 'savings' },
  { label: t('accounts.types.credit_card'), value: 'credit_card' },
  { label: t('accounts.types.loan'), value: 'loan' },
  { label: t('accounts.types.investment'), value: 'investment' },
  { label: t('accounts.types.property'), value: 'property' },
  { label: t('accounts.types.crypto'), value: 'crypto' },
  { label: t('accounts.types.vehicle'), value: 'vehicle' },
  { label: t('accounts.types.cash'), value: 'cash' },
  { label: t('accounts.types.other'), value: 'other' },
])

const classificationOptions = computed(() => [
  { label: t('accounts.classifications.asset'), value: 'asset' },
  { label: t('accounts.classifications.liability'), value: 'liability' },
])

// ── State ──────────────────────────────────────────────────────────────────
const formRef = ref<FormInst | null>(null)
const isEditing = ref(false)

const formValue = ref({
  name: '',
  type: 'checking' as Account['type'],
  classification: 'asset' as Account['classification'],
  currency_code: preferences.value.currency || 'AUD',
  opening_balance_dollars: 0,
  opening_balance_date: null as number | null,
  interest_rate: null as number | null,
  rate_type: 'fixed' as 'fixed' | 'variable',
  term_months: null as number | null,
  original_balance_dollars: null as number | null,
  institution_name: '',
  notes: '',
})

// ── Validation rules ───────────────────────────────────────────────────────
const rules = computed<FormRules>(() => ({
  name: [
    { required: true, message: t('accounts.validation.name_req'), trigger: ['input', 'blur'] },
    {
      min: 1,
      max: 100,
      message: t('accounts.validation.name_len'),
      trigger: ['input', 'blur'],
    },
  ] as FormItemRule[],
  type: [
    { required: true, message: t('accounts.validation.type_req'), trigger: ['change', 'blur'] },
  ] as FormItemRule[],
  classification: [
    { required: true, message: t('accounts.validation.class_req'), trigger: ['change', 'blur'] },
  ] as FormItemRule[],
  currency_code: [
    { required: true, message: t('accounts.validation.currency_req'), trigger: ['input', 'blur'] },
    {
      pattern: /^[A-Z]{3}$/,
      message: t('accounts.validation.currency_format'),
      trigger: ['input', 'blur'],
    },
  ] as FormItemRule[],
  opening_balance_dollars: [
    {
      type: 'number',
      required: true,
      message: t('accounts.validation.balance_req'),
      trigger: ['input', 'blur'],
    },
  ] as FormItemRule[],
}))

// ── Sync editing account into form ─────────────────────────────────────────
watch(
  () => props.editingAccount,
  (account) => {
    if (account) {
      isEditing.value = true
      formValue.value = {
        name: account.name,
        type: account.type,
        classification: account.classification,
        currency_code: account.currency_code,
        opening_balance_dollars: parseFloat(account.opening_balance),
        opening_balance_date: account.opening_balance_date
          ? new Date(account.opening_balance_date).getTime()
          : null,
        interest_rate: account.interest_rate ? parseFloat(account.interest_rate) : null,
        rate_type: account.rate_type || 'fixed',
        term_months: account.term_months,
        original_balance_dollars: account.original_balance ? parseFloat(account.original_balance) : null,
        institution_name: account.institution_name ?? '',
        notes: account.notes ?? '',
      }
    } else {
      resetForm()
    }
  },
  { immediate: true }
)

// ── Auto-fill classification based on type ────────────────────────────────
watch(
  () => formValue.value.type,
  (newType) => {
    const liabilities: Account['type'][] = ['loan', 'credit_card']
    formValue.value.classification = liabilities.includes(newType) ? 'liability' : 'asset'
  }
)

function resetForm() {
  isEditing.value = false
  formValue.value = {
    name: '',
    type: 'checking',
    classification: 'asset',
    currency_code: preferences.value.currency || 'AUD',
    opening_balance_dollars: 0,
    opening_balance_date: null,
    interest_rate: null,
    rate_type: 'fixed',
    term_months: null,
    original_balance_dollars: null,
    institution_name: '',
    notes: '',
  }
  // Clear validation state on next tick
  formRef.value?.restoreValidation()
}

async function handleSubmit() {
  try {
    await formRef.value?.validate()
  } catch {
    return // validation failed
  }

  emit('submit', {
    name: formValue.value.name.trim(),
    type: formValue.value.type,
    classification: formValue.value.classification,
    currency_code: formValue.value.currency_code.toUpperCase(),
    opening_balance: (formValue.value.opening_balance_dollars ?? 0).toFixed(4),
    opening_balance_date: formValue.value.opening_balance_date
      ? new Date(formValue.value.opening_balance_date).toISOString().split('T')[0]
      : null,
    interest_rate: formValue.value.interest_rate !== null ? formValue.value.interest_rate.toString() : null,
    rate_type: formValue.value.rate_type,
    term_months: formValue.value.term_months,
    original_balance: formValue.value.original_balance_dollars !== null 
      ? formValue.value.original_balance_dollars.toFixed(4) 
      : null,
    institution_name: formValue.value.institution_name.trim() || null,
    notes: formValue.value.notes.trim() || null,
  })
  resetForm()
}

function handleCancel() {
  resetForm()
  emit('cancel')
}
</script>

<template>
  <div class="account-form">
    <NH3 class="form-title">
      {{ isEditing ? $t('accounts.edit_account') : $t('accounts.new_account') }}
    </NH3>

    <NForm
      ref="formRef"
      :model="formValue"
      :rules="rules"
      label-placement="top"
      label-width="auto"
      size="small"
    >
      <!-- Required fields -->
      <NFormItem :label="$t('accounts.form.acc_name')" path="name" required>
        <NInput
          v-model:value="formValue.name"
          :placeholder="$t('accounts.form.acc_name_placeholder')"
          clearable
        />
      </NFormItem>

      <div class="row-2col">
        <NFormItem :label="$t('accounts.columns.type')" path="type" required>
          <NSelect v-model:value="formValue.type" :options="typeOptions" />
        </NFormItem>

        <NFormItem :label="$t('accounts.columns.classification')" path="classification" required>
          <NSelect v-model:value="formValue.classification" :options="classificationOptions" />
        </NFormItem>
      </div>

      <div class="row-2col">
        <NFormItem :label="$t('accounts.form.opening_balance')" path="opening_balance_dollars" required>
          <NInputNumber
            v-model:value="formValue.opening_balance_dollars"
            :show-button="false"
            style="width: 100%"
            placeholder="0.00"
            :precision="2"
          />
        </NFormItem>

        <NFormItem :label="$t('common.currency')" path="currency_code" required>
          <NInput
            v-model:value="formValue.currency_code"
            maxlength="3"
            style="width: 100%"
            placeholder="AUD"
          />
        </NFormItem>
      </div>

      <NFormItem :label="$t('accounts.form.opening_date')" path="opening_balance_date">
        <NDatePicker
          v-model:value="formValue.opening_balance_date"
          type="date"
          clearable
          style="width: 100%"
        />
      </NFormItem>

      <!-- Loan Specific Logic -->
      <template v-if="formValue.type === 'loan'">
        <NDivider style="margin: 8px 0">{{ $t('accounts.form.loan_details') }}</NDivider>
        
        <div class="row-2col">
          <NFormItem :label="$t('accounts.form.interest_rate')" path="interest_rate">
            <NInputNumber
              v-model:value="formValue.interest_rate"
              placeholder="0.00"
              :precision="2"
              :min="0"
              style="width: 100%"
            />
          </NFormItem>
          <NFormItem :label="$t('accounts.form.rate_type')" path="rate_type">
            <NSelect
              v-model:value="formValue.rate_type"
              :options="[
                { label: $t('accounts.form.fixed'), value: 'fixed' },
                { label: $t('accounts.form.variable'), value: 'variable' }
              ]"
            />
          </NFormItem>
        </div>

        <div class="row-2col">
          <NFormItem :label="$t('accounts.form.term')" path="term_months">
            <NInputNumber
              v-model:value="formValue.term_months"
              :placeholder="$t('accounts.form.term_placeholder')"
              :min="1"
              style="width: 100%"
            />
          </NFormItem>
          <NFormItem :label="$t('accounts.form.original_balance')" path="original_balance_dollars">
            <NInputNumber
              v-model:value="formValue.original_balance_dollars"
              :placeholder="$t('accounts.form.original_balance_placeholder')"
              :precision="2"
              :min="0"
              style="width: 100%"
            />
          </NFormItem>
        </div>
      </template>

      <NDivider style="margin: 8px 0" />

      <!-- Optional fields -->
      <NFormItem :label="$t('accounts.form.institution')" path="institution_name">
        <NInput
          v-model:value="formValue.institution_name"
          :placeholder="$t('accounts.form.institution_placeholder')"
          clearable
        />
      </NFormItem>

      <NFormItem :label="$t('accounts.form.notes')" path="notes">
        <NInput
          v-model:value="formValue.notes"
          type="textarea"
          :rows="3"
          :placeholder="$t('accounts.form.notes_placeholder')"
        />
      </NFormItem>

      <NSpace style="margin-top: 4px">
        <NButton type="primary" @click="handleSubmit">
          {{ isEditing ? $t('accounts.form.save_changes') : $t('accounts.add_account') }}
        </NButton>
        <NButton v-if="isEditing" @click="handleCancel">{{ $t('common.cancel') }}</NButton>
      </NSpace>
    </NForm>
  </div>
</template>

<style scoped>
.account-form {
  padding: 16px;
}

.form-title {
  margin-top: 0;
  margin-bottom: 16px;
}

.row-2col {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 12px;
}
</style>
