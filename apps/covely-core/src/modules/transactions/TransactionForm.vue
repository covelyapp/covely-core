<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, watch, computed } from 'vue'
import type { Transaction, CreateTransactionInput, UpdateTransactionInput } from './transactionsRepo'
import type { Account } from '@/modules/accounts/accountsRepo'
import {
  NForm,
  NFormItem,
  NInput,
  NInputNumber,
  NSelect,
  NDatePicker,
  NButton,
  NSpace,
  NDivider,
  NAutoComplete,
  type FormRules,
  type FormItemRule,
  type FormInst,
} from 'naive-ui'
import { createTransactionsRepo } from './transactionsRepo'
import { createCategoriesRepo, type Category } from '@/modules/categories/categoriesRepo'
import { createAutomationRulesRepo, type AutomationRule } from '@/modules/automation/automationRulesRepo'
import { applyRules } from '@/services/rulesEngineService'
import { useAccountRefresh } from '@/composables/useAccountRefresh'

const props = defineProps<{
  editingTransaction: Transaction | null
  accounts: Account[]
}>()

const emit = defineEmits<{
  submit: [data: CreateTransactionInput | UpdateTransactionInput | (UpdateTransactionInput & { target_account_id?: string })]
  cancel: []
  jumpTo: [txn: Transaction]
}>()

const { t } = useI18n()
const txnRepo = createTransactionsRepo()
const catRepo = createCategoriesRepo()
const rulesRepo = createAutomationRulesRepo()
const { accountRefreshVersion } = useAccountRefresh()

// ── Options ────────────────────────────────────────────────────────────────
const typeOptions = computed(() => [
  { label: t('transactions.stats.expense'), value: 'expense' },
  { label: t('transactions.stats.income'), value: 'income' },
  { label: t('transactions.stats.loan_payment'), value: 'loan_payment' },
  { label: t('transactions.stats.transfer'), value: 'transfer' },
  { label: t('transactions.stats.adjustment'), value: 'adjustment' },
])

const statusOptions = computed(() => [
  { label: t('transactions.status.posted'), value: 'posted' },
  { label: t('transactions.status.pending'), value: 'pending' },
  { label: t('transactions.status.reconciled'), value: 'reconciled' },
  { label: t('transactions.status.void'), value: 'void' },
])

const accountOptions = computed(() =>
  props.accounts.map((a) => ({ label: a.name, value: a.id }))
)

const categories = ref<Category[]>([])
const automationRules = ref<AutomationRule[]>([])
const categoryOptions = computed(() => {
  const options = categories.value.map(c => {
    let label = c.name
    let sortName = c.name
    if (c.parent_id) {
      const parent = categories.value.find(p => p.id === c.parent_id)
      if (parent) {
        label = `${parent.name} > ${c.name}`
        sortName = `${parent.name} ${c.name}`
      }
    }
    const emoji = c.kind === 'income' ? '🟢' : '🔴'
    return {
      label: `${emoji} ${label}`,
      value: c.id,
      kind: c.kind,
      sortName: sortName.toLowerCase()
    }
  })

  // Sort: Expenses first (🔴), then Income (🟢), then Alpha by name
  options.sort((a, b) => {
    if (a.kind !== b.kind) {
      return a.kind === 'expense' ? -1 : 1
    }
    return a.sortName.localeCompare(b.sortName)
  })

  return [
    { label: t('transactions.filters.uncategorised_only').replace(' Only', ''), value: '' },
    ...options
  ]
})

const uniqueMerchants = ref<string[]>([])
const merchantOptions = computed(() => {
  return uniqueMerchants.value.map(m => ({ label: m, value: m }))
})

const targetAccountOptions = computed(() =>
  props.accounts
    .filter((a) => a.id !== formValue.value.account_id)
    .map((a) => ({ label: a.name, value: a.id }))
)

const isLinkedTransfer = computed(() => !!props.editingTransaction?.transfer_group_id)

const targetAccountLabel = computed(() => {
  return formValue.value.amount_dollars >= 0
    ? t('transactions.form.from_acc')
    : t('transactions.form.to_acc')
})

const counterpartTxn = ref<Transaction | null>(null)

const counterpartAccountName = computed(() => {
  if (!counterpartTxn.value) return 'Unknown Account'
  const acc = props.accounts.find(a => a.id === counterpartTxn.value!.account_id)
  return acc ? acc.name : 'Unknown Account'
})

// ── State ──────────────────────────────────────────────────────────────────
const formRef = ref<FormInst | null>(null)
const isEditing = ref(false)

const formValue = ref({
  account_id: '' as string,
  target_account_id: '' as string,
  type: 'expense' as Transaction['type'],
  status: 'posted' as Transaction['status'],
  category_id: '' as string,
  amount_dollars: 0,
  currency_code: 'AUD',
  occurred_on: Date.now() as number | null,  // NDatePicker uses timestamp
  description: '',
  merchant_name: '',
  notes: '',
  tags: [] as string[],
})

const isSplitParent = computed(() => props.editingTransaction?.category_id === 'cat-sys-split')

// ── Validation ─────────────────────────────────────────────────────────────
const rules = computed<FormRules>(() => ({
  account_id: [
    { required: true, message: t('transactions.validation.acc_req'), trigger: ['change', 'blur'] },
  ] as FormItemRule[],
  target_account_id: [
    {
      validator(_rule) {
        return true
      },
      trigger: ['change', 'blur']
    }
  ] as FormItemRule[],
  type: [
    { required: true, message: t('transactions.validation.type_req'), trigger: ['change', 'blur'] },
  ] as FormItemRule[],
  status: [
    { required: true, message: t('transactions.validation.status_req'), trigger: ['change', 'blur'] },
  ] as FormItemRule[],
  amount_dollars: [
    { required: true, type: 'number', message: t('transactions.validation.amt_req'), trigger: ['input', 'blur'] },
    {
      type: 'number',
      validator(_rule, value: number) {
        if (value === 0) return new Error(t('transactions.validation.amt_zero'))
        return true
      },
      trigger: ['input', 'blur'],
    },
  ] as FormItemRule[],
  currency_code: [
    { required: true, message: t('transactions.validation.currency_req'), trigger: ['input', 'blur'] },
    {
      pattern: /^[A-Z]{3}$/,
      message: t('transactions.validation.currency_format'),
      trigger: ['input', 'blur'],
    },
  ] as FormItemRule[],
  occurred_on: [
    { required: true, type: 'number', message: t('transactions.validation.date_req'), trigger: ['change', 'blur'] },
  ] as FormItemRule[],
  category_id: [
    {
      validator(_rule, value: string) {
        if (!value) return true // Uncategorised is always fine
        const cat = categories.value.find(c => c.id === value)
        if (!cat) return true

        const type = formValue.value.type

        // Rules:
        // 1. Income type -> Income kind category
        // 2. Expense / Loan Payment / Adjustment -> Expense kind category
        // 3. Transfer -> Usually no category, but if present, skip strict check or assume compatible

        if (type === 'income' && cat.kind !== 'income') {
          return new Error(t('transactions.validation.income_cat_err'))
        }

        const isExpenseLike = ['expense', 'loan_payment'].includes(type)
        if (isExpenseLike && cat.kind !== 'expense') {
          return new Error(type === 'loan_payment' ? t('transactions.validation.loan_cat_err') : t('transactions.validation.expense_cat_err'))
        }

        return true
      },
      trigger: ['change', 'blur']
    }
  ] as FormItemRule[]
}))

// ── Sync editing transaction into form ─────────────────────────────────────
watch(
  () => props.editingTransaction,
  async (txn) => {
    // Lazy load merchants, categories, and rules when modal opens
    if (uniqueMerchants.value.length === 0) {
      uniqueMerchants.value = await txnRepo.getUniqueMerchants()
    }
    if (automationRules.value.length === 0) {
      automationRules.value = await rulesRepo.list()
    }
    categories.value = await catRepo.list()

    if (txn) {
      if (txn.transfer_group_id) {
        counterpartTxn.value = await txnRepo.getLinkedCounterpart(txn.id, txn.transfer_group_id)
      } else {
        counterpartTxn.value = null
      }
      isEditing.value = true
      formValue.value = {
        account_id: txn.account_id,
        target_account_id: '',
        type: txn.type,
        status: txn.status,
        category_id: txn.category_id ?? '',
        amount_dollars: parseFloat(txn.amount),
        currency_code: txn.currency_code,
        occurred_on: new Date(txn.occurred_on).getTime(),
        description: txn.description ?? '',
        merchant_name: txn.merchant_name ?? '',
        notes: txn.notes ?? '',
        tags: txn.tags ?? [],
      }
    } else {
      resetForm()
    }
  },
  { immediate: true }
)

function resetForm() {
  isEditing.value = false
  counterpartTxn.value = null
  formValue.value = {
    account_id: '',
    target_account_id: '',
    type: 'expense',
    status: 'posted',
    category_id: '',
    amount_dollars: 0,
    currency_code: 'AUD',
    occurred_on: Date.now(),
    description: '',
    merchant_name: '',
    notes: '',
    tags: [],
  }
  formRef.value?.restoreValidation()
}

watch(accountRefreshVersion, async () => {
  categories.value = await catRepo.list()
  automationRules.value = await rulesRepo.list()
})

// Auto-select category for Loan Payments & Validate compatibility
watch(() => formValue.value.type, (newType) => {
  if (newType === 'loan_payment' && !formValue.value.category_id) {
    // Standard Loan Repayment category ID from migration 015
    const repaymentCat = categories.value.find(c => c.id === 'cat-fin-repayment' || c.name === 'Loan Repayment')
    if (repaymentCat) {
      formValue.value.category_id = repaymentCat.id
    }
  }

  // Trigger re-validation of category and target account when type changes
  formRef.value?.validate(undefined, (rule) => (rule as any).path === 'category_id' || (rule as any).path === 'target_account_id').catch(() => { })
})

watch(() => formValue.value.category_id, () => {
  // Trigger re-validation of type just in case (though normally type is the driver)
  formRef.value?.validate(undefined, (rule) => (rule as any).path === 'type').catch(() => { })
})

// Contextual Type Switching: If account is Loan and type is Income, switch to Loan Payment
watch(() => formValue.value.account_id, (newAccountId) => {
  if (!newAccountId) return
  const account = props.accounts.find(a => a.id === newAccountId)
  if (account?.type === 'loan' && formValue.value.type === 'income') {
    formValue.value.type = 'loan_payment'
  }
})

// Auto-suggest Category using Rules Engine or Past History
watch([() => formValue.value.description, () => formValue.value.merchant_name], async ([desc, merch]) => {
  if (isEditing.value) return // Don't auto-suggest on edit
  if (formValue.value.category_id) return // Don't override user selection if one exists

  // 1. Try Automation Rules Engine first
  if (automationRules.value.length > 0 && (desc || merch)) {
    const matched = applyRules(automationRules.value, {
      description: desc || null,
      merchant_name: merch || null,
      amount: formValue.value.amount_dollars,
      type: formValue.value.type
    })
    if (matched.categoryId) {
      formValue.value.category_id = matched.categoryId
      return
    }
  }

  // 2. Fallback: learn from exact past identical descriptions
  if ((desc && desc.length > 2) || (merch && merch.length > 2)) {
    const term = merch || desc
    const previousTxns = await txnRepo.list({ search_query: term, limit: 5 })

    // Find the most recent exact match that has a category
    const exactPast = previousTxns.find(prev =>
      prev.category_id &&
      ((desc && prev.description && prev.description.toLowerCase() === desc.toLowerCase()) ||
        (merch && prev.merchant_name && prev.merchant_name.toLowerCase() === merch.toLowerCase()))
    )

    if (exactPast) {
      formValue.value.category_id = exactPast.category_id || ''
    }
  }
})

async function handleSubmit() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }

  const occurred_on = formValue.value.occurred_on
    ? new Date(formValue.value.occurred_on).toISOString().split('T')[0]
    : new Date().toISOString().split('T')[0]

  emit('submit', {
    account_id: formValue.value.account_id,
    type: formValue.value.type,
    status: formValue.value.status,
    category_id: formValue.value.category_id || null,
    amount: (formValue.value.amount_dollars ?? 0).toFixed(4),
    currency_code: formValue.value.currency_code.toUpperCase(),
    occurred_on,
    description: formValue.value.description.trim() || null,
    merchant_name: formValue.value.merchant_name.trim() || null,
    tags: formValue.value.tags.length > 0 ? formValue.value.tags : null,
    notes: formValue.value.notes.trim() || null,
    target_account_id: formValue.value.type === 'transfer' ? formValue.value.target_account_id : undefined,
  } as any)
  resetForm()
}

function handleCancel() {
  resetForm()
  emit('cancel')
}

</script>

<template>
  <div class="transaction-form">
    <NForm ref="formRef" :model="formValue" :rules="rules" label-placement="top" label-width="auto" size="small">
      <div class="row-2col">
        <NFormItem :label="$t('common.account')" path="account_id" required>
          <NSelect
v-model:value="formValue.account_id" :options="accountOptions"
            :placeholder="$t('transactions.form.acc_placeholder')" filterable />
        </NFormItem>

        <NFormItem :label="$t('common.date')" path="occurred_on" required>
          <NDatePicker v-model:value="formValue.occurred_on" type="date" style="width: 100%" clearable />
        </NFormItem>
      </div>

      <div class="row-3col">
        <NFormItem :label="$t('common.type')" path="type" required>
          <NSelect v-model:value="formValue.type" :options="typeOptions" :disabled="isSplitParent" />
        </NFormItem>

        <NFormItem :label="$t('common.status')" path="status" required>
          <NSelect v-model:value="formValue.status" :options="statusOptions" />
        </NFormItem>

        <NFormItem v-if="formValue.type !== 'transfer'" :label="$t('common.category')" path="category_id">
          <NSelect
v-model:value="formValue.category_id" :options="categoryOptions"
            :placeholder="$t('transactions.filters.uncategorised_only').replace(' Only', '')" filterable clearable
            :disabled="isSplitParent" />
        </NFormItem>
        <NFormItem v-else-if="!isLinkedTransfer" :label="targetAccountLabel" path="target_account_id">
          <NSelect
v-model:value="formValue.target_account_id" :options="targetAccountOptions"
            :placeholder="$t('transactions.form.dest_placeholder')" filterable clearable />
        </NFormItem>
        <NFormItem v-else :label="$t('transactions.form.to_acc')">
          <NSpace align="center" :wrap="false" style="width: 100%">
            <NInput :value="`Linked to: ${counterpartAccountName}`" disabled style="flex: 1" />
            <NButton 
              v-if="counterpartTxn" 
              size="small" 
              quaternary 
              type="info"
              :title="$t('transactions.form.jump_hint')"
              @click="emit('jumpTo', counterpartTxn)"
            >
              {{ $t('common.jump') }}
            </NButton>
          </NSpace>
        </NFormItem>
      </div>

      <div
v-if="formValue.type === 'transfer' && !isLinkedTransfer"
        style="font-size: 11px; color: #f0a020; margin-top: -8px; margin-bottom: 12px; line-height: 1.2; padding-left: 4px;">
        ⚠️ {{ $t('transactions.form.transfer_optional_hint') }}
      </div>

      <NDivider style="margin: 4px 0 16px" />

      <div class="row-2col">
        <NFormItem :label="$t('common.description')" path="description">
          <NInput
v-model:value="formValue.description" :placeholder="$t('transactions.form.desc_placeholder')"
            clearable />
        </NFormItem>

        <NFormItem :label="$t('common.merchant')" path="merchant_name">
          <NAutoComplete
v-model:value="formValue.merchant_name" :options="merchantOptions"
            :placeholder="$t('transactions.form.merchant_placeholder')" clearable />
        </NFormItem>
      </div>

      <div class="row-3col-amt">
        <NFormItem :label="$t('common.amount')" path="amount_dollars" required>
          <NInputNumber
v-model:value="formValue.amount_dollars" :show-button="false" style="width: 100%"
            placeholder="0.00" :precision="2" :disabled="isSplitParent" />
          <div v-if="isSplitParent" style="font-size: 11px; color: #8c8fa8; margin-top: 4px; line-height: 1.2;">
            ⚠️ {{ $t('transactions.split.parent_edit_warning') }}
          </div>
        </NFormItem>

        <NFormItem :label="$t('common.currency')" path="currency_code" required>
          <NInput v-model:value="formValue.currency_code" maxlength="3" style="width: 100%" placeholder="AUD" />
        </NFormItem>

        <NFormItem :label="$t('common.tags')" path="tags">
          <NSelect
v-model:value="formValue.tags" multiple filterable tag
            :placeholder="$t('transactions.form.tags_placeholder')" :options="[]" />
        </NFormItem>
      </div>

      <!-- Notes takes full width at the bottom -->
      <NFormItem :label="$t('common.notes')" path="notes">
        <NInput
v-model:value="formValue.notes" type="textarea" :rows="2"
          :placeholder="$t('transactions.form.notes_placeholder')" />
      </NFormItem>

      <NSpace style="margin-top: 16px; justify-content: flex-end">
        <NButton v-if="isEditing" @click="handleCancel">{{ $t('common.cancel') }}</NButton>
        <NButton type="primary" @click="handleSubmit">
          {{ isEditing ? $t('transactions.actions.save_changes') : $t('transactions.add_transaction') }}
        </NButton>
      </NSpace>
    </NForm>
  </div>
</template>

<style scoped>
.transaction-form {
  padding: 8px 4px;
}

.row-2col {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 16px;
}

.row-3col {
  display: grid;
  grid-template-columns: 1fr 1fr 1.5fr;
  gap: 0 16px;
}

.row-3col-amt {
  display: grid;
  grid-template-columns: 1fr 100px 2fr;
  gap: 0 16px;
}
</style>
