<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NForm,
  NFormItem,
  NInput,
  NSelect,
  NButton,
  NSpace,
  type FormRules,
  type FormItemRule,
  type FormInst
} from 'naive-ui'
import { type CreateSecurityInput, type Security } from './securitiesRepo'

const props = defineProps<{
  editingSecurity: Security | null
}>()

const emit = defineEmits<{
  submit: [data: CreateSecurityInput]
  cancel: []
}>()

const { t } = useI18n()

const typeOptions = computed(() => [
  { label: t('wealth.securities.form.types.stock'), value: 'stock' },
  { label: t('wealth.securities.form.types.mf_etf'), value: 'mf_etf' },
  { label: t('wealth.securities.form.types.bonds'), value: 'bonds' },
  { label: t('wealth.securities.form.types.commodities'), value: 'commodities' },
  { label: t('wealth.securities.form.types.crypto'), value: 'crypto' },
  { label: t('wealth.securities.form.types.managed_fund'), value: 'managed_fund' },
  { label: t('wealth.securities.form.types.other'), value: 'other' },
  { label: t('wealth.securities.form.types.cash'), value: 'cash' },
])

const formRef = ref<FormInst | null>(null)
const isEditing = ref(false)

const formValue = ref<CreateSecurityInput>({
  symbol: '',
  name: '',
  type: 'stock',
  exchange: '',
  currency_code: 'AUD',
})

const rules = computed<FormRules>(() => ({
  symbol: [{ required: true, message: t('wealth.securities.form.validation.symbol_req'), trigger: ['input', 'blur'] }] as FormItemRule[],
  name: [{ required: true, message: t('wealth.securities.form.validation.name_req'), trigger: ['input', 'blur'] }] as FormItemRule[],
  type: [{ required: true, message: t('wealth.securities.form.validation.type_req'), trigger: ['change', 'blur'] }] as FormItemRule[],
}))

watch(
  () => props.editingSecurity,
  (security) => {
    if (security) {
      isEditing.value = true
      formValue.value = {
        symbol: security.symbol,
        name: security.name,
        type: security.type,
        exchange: security.exchange,
        currency_code: security.currency_code,
      }
    } else {
      resetForm()
    }
  },
  { immediate: true }
)

function resetForm() {
  isEditing.value = false
  formValue.value = {
    symbol: '',
    name: '',
    type: 'stock',
    exchange: '',
    currency_code: 'AUD',
  }
}

async function handleSubmit() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }
  emit('submit', { ...formValue.value })
}
</script>

<template>
  <div class="security-form">
    <NForm ref="formRef" :model="formValue" :rules="rules" label-placement="top">
      <NFormItem :label="$t('wealth.securities.form.labels.symbol')" path="symbol" required>
        <NInput v-model:value="formValue.symbol" :placeholder="$t('wealth.securities.form.placeholders.symbol')" />
        <template #feedback>
          {{ $t('wealth.securities.form.feedback.exchange_suffix') }}
        </template>
      </NFormItem>
      <NFormItem :label="$t('wealth.securities.form.labels.name')" path="name" required>
        <NInput v-model:value="formValue.name" :placeholder="$t('wealth.securities.form.placeholders.name')" />
      </NFormItem>
      <div class="row-2col">
        <NFormItem :label="$t('wealth.securities.form.labels.type')" path="type" required>
          <NSelect v-model:value="formValue.type" :options="typeOptions" />
        </NFormItem>
        <NFormItem :label="$t('wealth.securities.form.labels.currency')" path="currency_code">
          <NInput v-model:value="formValue.currency_code" :placeholder="$t('wealth.securities.form.placeholders.currency')" />
        </NFormItem>
      </div>
      <NFormItem :label="$t('wealth.securities.form.labels.exchange')" path="exchange">
        <NInput v-model:value="formValue.exchange" :placeholder="$t('wealth.securities.form.placeholders.exchange')" />
      </NFormItem>

      <NSpace justify="end">
        <NButton @click="$emit('cancel')">{{ $t('wealth.securities.form.actions.cancel') }}</NButton>
        <NButton type="primary" @click="handleSubmit">
          {{ isEditing ? $t('wealth.securities.form.actions.save_changes') : $t('wealth.securities.form.actions.add_asset') }}
        </NButton>
      </NSpace>
    </NForm>
  </div>
</template>

<style scoped>
.row-2col {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 16px;
}
</style>
