<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, computed } from 'vue'
import {
  NForm,
  NFormItem,
  NSelect,
  NInputNumber,
  NInput,
  NDatePicker,
  NButton,
  NSpace,
  NDivider,
  type FormRules,
  type FormItemRule,
  type FormInst,
} from 'naive-ui'
import type { Account } from '@/modules/accounts/accountsRepo'
import type { TransferAccountsInput } from './transactionsRepo'

const props = defineProps<{
  accounts: Account[]
}>()

const emit = defineEmits<{
  submit: [data: TransferAccountsInput]
  cancel: []
}>()

const { t } = useI18n()
const formRef = ref<FormInst | null>(null)

const formValue = ref({
  sourceAccountId: '',
  destinationAccountId: '',
  amount_dollars: 0,
  occurred_on: Date.now() as number | null,
  description: '',
  notes: '',
})

const accountOptions = computed(() =>
  props.accounts.map((a) => ({ label: `${a.name} (${a.currency_code})`, value: a.id }))
)

const rules = computed<FormRules>(() => ({
  sourceAccountId: [
    { required: true, message: t('transactions.validation.source_acc_req'), trigger: ['change', 'blur'] },
  ] as FormItemRule[],
  destinationAccountId: [
    { required: true, message: t('transactions.validation.dest_acc_req'), trigger: ['change', 'blur'] },
    {
      validator(_rule, value: string) {
        if (value === formValue.value.sourceAccountId && value !== '') {
          return new Error(t('transactions.validation.diff_acc_err'))
        }
        return true
      },
      trigger: ['change', 'blur'],
    },
  ] as FormItemRule[],
  amount_dollars: [
    { required: true, type: 'number', message: t('transactions.validation.amt_req'), trigger: ['input', 'blur'] },
    {
      type: 'number',
      validator(_rule, value: number) {
        if (value <= 0) return new Error(t('transactions.validation.amt_positive'))
        return true
      },
      trigger: ['input', 'blur'],
    },
  ] as FormItemRule[],
  occurred_on: [
    { required: true, type: 'number', message: t('transactions.validation.date_req'), trigger: ['change', 'blur'] },
  ] as FormItemRule[],
}))

async function handleSubmit() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }

  const occurredOn = formValue.value.occurred_on
    ? new Date(formValue.value.occurred_on).toISOString().split('T')[0]
    : new Date().toISOString().split('T')[0]

  emit('submit', {
    source_account_id: formValue.value.sourceAccountId,
    destination_account_id: formValue.value.destinationAccountId,
    amount: (formValue.value.amount_dollars ?? 0).toFixed(4),
    occurred_on: occurredOn,
    description: formValue.value.description.trim() || null,
    notes: formValue.value.notes.trim() || null,
  })
}

function handleCancel() {
  emit('cancel')
}

</script>

<template>
  <NForm
    ref="formRef"
    :model="formValue"
    :rules="rules"
    label-placement="top"
    label-width="auto"
    size="small"
  >
    <NFormItem :label="$t('transactions.form.from_acc')" path="sourceAccountId" required>
      <NSelect
        v-model:value="formValue.sourceAccountId"
        :options="accountOptions"
        :placeholder="$t('transactions.form.source_placeholder')"
        filterable
      />
    </NFormItem>

    <NFormItem :label="$t('transactions.form.to_acc')" path="destinationAccountId" required>
      <NSelect
        v-model:value="formValue.destinationAccountId"
        :options="accountOptions"
        :placeholder="$t('transactions.form.dest_placeholder')"
        filterable
      />
    </NFormItem>

    <div class="row-2col">
      <NFormItem :label="`${$t('common.amount')} ($)`" path="amount_dollars" required>
        <NInputNumber
          v-model:value="formValue.amount_dollars"
          :show-button="false"
          style="width: 100%"
          placeholder="0.00"
          :precision="2"
        />
      </NFormItem>

      <NFormItem :label="$t('common.date')" path="occurred_on" required>
        <NDatePicker
          v-model:value="formValue.occurred_on"
          type="date"
          style="width: 100%"
          clearable
        />
      </NFormItem>
    </div>

    <NDivider style="margin: 8px 0" />

    <NFormItem :label="$t('common.description')" path="description">
      <NInput v-model:value="formValue.description" :placeholder="$t('transactions.form.transfer_desc_placeholder')" clearable />
    </NFormItem>

    <NFormItem :label="$t('common.notes')" path="notes">
      <NInput
        v-model:value="formValue.notes"
        type="textarea"
        :rows="3"
        :placeholder="$t('transactions.form.notes_placeholder')"
      />
    </NFormItem>

    <NSpace justify="end" style="margin-top: 16px">
      <NButton @click="handleCancel">{{ $t('common.cancel') }}</NButton>
      <NButton type="primary" @click="handleSubmit">{{ $t('transactions.actions.confirm_transfer') }}</NButton>
    </NSpace>
  </NForm>
</template>

<style scoped>
.row-2col {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 12px;
}
</style>
