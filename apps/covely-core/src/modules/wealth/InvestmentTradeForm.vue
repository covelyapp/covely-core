<script setup lang="ts">
import { ref, computed } from 'vue'
import { useI18n } from 'vue-i18n'
import Big from 'big.js'
import {
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NSelect,
  NDatePicker,
  NButton,
  NSpace,
  NPopconfirm,
  useMessage,
  type FormInst
} from 'naive-ui'
import {
  createInvestmentTransactionsRepo,
  type InvestmentTransactionType,
  type CreateInvestmentTransactionInput,
  type InvestmentTransaction
} from './investmentTransactionsRepo'
import { type Security } from './securitiesRepo'
import { type Account } from '@/modules/accounts/accountsRepo'

const { t } = useI18n()
const props = defineProps<{
  accounts: Account[]
  securities: Security[]
  defaultAccountId?: string
  transaction?: InvestmentTransaction
}>()

const emit = defineEmits<{
  success: []
  cancel: []
}>()

const message = useMessage()
const repo = createInvestmentTransactionsRepo()

const typeOptions = computed(() => [
  { label: t('wealth.form.types.buy'), value: 'buy' },
  { label: t('wealth.form.types.sell'), value: 'sell' },
  { label: t('wealth.form.types.deposit'), value: 'deposit' },
  { label: t('wealth.form.types.withdraw'), value: 'withdraw' },
])

const isEdit = computed(() => !!props.transaction)

const formRef = ref<FormInst | null>(null)
const formValue = ref({
  account_id: props.transaction?.account_id || props.defaultAccountId || '',
  security_id: props.transaction?.security_id || null,
  type: props.transaction?.type || 'buy' as InvestmentTransactionType,
  occurred_on: props.transaction ? new Date(props.transaction.occurred_on).getTime() : Date.now(),
  units: props.transaction?.units || 0,
  price_dollars: props.transaction?.price ? parseFloat(props.transaction.price) : 0,
  commission_dollars: props.transaction?.commission ? parseFloat(props.transaction.commission) : 0,
  notes: props.transaction?.notes || '',
})

const needsSecurity = computed(() => ['buy', 'sell'].includes(formValue.value.type))

const accountOptions = computed(() => {
  const investmentTypes: Account['type'][] = ['investment', 'crypto', 'property', 'other']
  return (props.accounts || [])
    .filter(a => investmentTypes.includes(a.type))
    .map(a => ({ label: a.name, value: a.id }))
})

const securityOptions = computed(() =>
  (props.securities || []).map(s => ({ label: `[${s.symbol}] ${s.name}`, value: s.id }))
)

async function handleDelete() {
  if (!props.transaction) return
  try {
    await repo.remove(props.transaction.id)
    message.success(t('wealth.form.messages.deleted'))
    emit('success')
  } catch (e: any) {
    message.error(t('wealth.form.messages.delete_failed', { error: e.message }))
  }
}

async function handleSubmit() {
  const units = new Big(formValue.value.units || 0)
  const price = new Big(formValue.value.price_dollars || 0)
  const commission = new Big(formValue.value.commission_dollars || 0)

  let amount = new Big(0)
  if (formValue.value.type === 'buy') {
    amount = units.times(price).plus(commission).times(-1)
  } else if (formValue.value.type === 'sell') {
    amount = units.times(price).minus(commission)
  } else if (formValue.value.type === 'deposit') {
    amount = price
  } else if (formValue.value.type === 'withdraw') {
    amount = price.times(-1)
  }

  const input: CreateInvestmentTransactionInput = {
    account_id: formValue.value.account_id,
    security_id: needsSecurity.value ? formValue.value.security_id : null,
    type: formValue.value.type,
    occurred_on: new Date(formValue.value.occurred_on).toISOString().split('T')[0],
    units: needsSecurity.value ? units.toNumber() : 0,
    price: needsSecurity.value ? price.toFixed(4) : null,
    amount: amount.toFixed(4),
    commission: commission.toFixed(4),
    notes: formValue.value.notes.trim() || null
  }

  try {
    if (isEdit.value && props.transaction) {
      await repo.update(props.transaction.id, input)
      message.success(t('wealth.form.messages.saved'))
    } else {
      await repo.create(input)
      message.success(t('wealth.form.messages.recorded'))
    }
    emit('success')
  } catch (e: any) {
    message.error(t('wealth.form.messages.save_failed', { error: e.message }))
  }
}
</script>

<template>
  <div class="trade-form">
    <NForm ref="formRef" :model="formValue" label-placement="top">
      <div class="row-2col">
        <NFormItem :label="$t('wealth.form.labels.account')" required>
          <NSelect v-model:value="formValue.account_id" :options="accountOptions" />
        </NFormItem>
        <NFormItem :label="$t('wealth.form.labels.txn_type')" required>
          <NSelect v-model:value="formValue.type" :options="typeOptions" />
        </NFormItem>
      </div>

      <NFormItem :label="$t('wealth.form.labels.date')" required>
        <NDatePicker v-model:value="formValue.occurred_on" type="date" style="width: 100%" />
      </NFormItem>

      <template v-if="needsSecurity">
        <NFormItem :label="$t('wealth.form.labels.security')" required>
          <NSelect v-model:value="formValue.security_id" :options="securityOptions" filterable />
        </NFormItem>
        <div class="row-2col">
          <NFormItem :label="$t('wealth.form.labels.units')" required>
            <NInputNumber v-model:value="formValue.units" :precision="4" :placeholder="$t('wealth.form.placeholders.amount')" style="width: 100%" />
          </NFormItem>
          <NFormItem :label="$t('wealth.form.labels.price')" required>
            <NInputNumber
v-model:value="formValue.price_dollars" :precision="4" :placeholder="$t('wealth.form.placeholders.amount')"
              style="width: 100%" />
          </NFormItem>
        </div>
        <NFormItem :label="$t('wealth.form.labels.commission')">
          <NInputNumber
v-model:value="formValue.commission_dollars" :precision="2" :placeholder="$t('wealth.form.placeholders.amount')"
            style="width: 100%" />
        </NFormItem>
      </template>
      <template v-else>
        <NFormItem :label="formValue.type === 'deposit' ? $t('wealth.form.labels.deposit_amt') : $t('wealth.form.labels.withdraw_amt')" required>
          <NInputNumber v-model:value="formValue.price_dollars" :precision="2" :placeholder="$t('wealth.form.placeholders.amount')" style="width: 100%" />
        </NFormItem>
      </template>

      <NFormItem :label="$t('wealth.form.labels.notes')">
        <NInput v-model:value="formValue.notes" type="textarea" :rows="2" :placeholder="$t('wealth.form.placeholders.notes')" />
      </NFormItem>

      <NSpace justify="end">
        <NPopconfirm v-if="isEdit" @positive-click="handleDelete">
          <template #trigger>
            <NButton type="error" tertiary>{{ $t('wealth.form.actions.delete') }}</NButton>
          </template>
          {{ $t('wealth.form.confirm_delete') }}
        </NPopconfirm>
        <NButton @click="$emit('cancel')">{{ $t('wealth.form.actions.cancel') }}</NButton>
        <NButton type="primary" @click="handleSubmit">
          {{ isEdit ? $t('wealth.form.actions.save_changes') : $t('wealth.form.actions.record_txn') }}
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
