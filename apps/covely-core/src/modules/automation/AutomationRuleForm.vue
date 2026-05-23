<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import {
  NForm,
  NFormItem,
  NInput,
  NSelect,
  NInputNumber,
  NButton,
  NSpace,
  NH3,
  NIcon,
  useDialog,
  type FormInst
} from 'naive-ui'
import { TrashOutline, AddOutline } from '@vicons/ionicons5'
import { 
  createAutomationRulesRepo, 
  findDuplicateRule, 
  type AutomationRule, 
  type CreateAutomationRuleInput, 
  type UpdateAutomationRuleInput, 
  type RuleCondition 
} from './automationRulesRepo'
import type { Category } from '@/modules/categories/categoriesRepo'

const props = defineProps<{
  editingRule: AutomationRule | null
  categories: Category[]
  prefillData?: Partial<CreateAutomationRuleInput> | null
}>()

const emit = defineEmits<{
  submit: [data: CreateAutomationRuleInput | UpdateAutomationRuleInput]
  cancel: []
}>()

const formRef = ref<FormInst | null>(null)
const dialog = useDialog()
const rulesRepo = createAutomationRulesRepo()
const isEditing = ref(false)

const formValue = ref({
  name: '',
  priority: 0,
  conditions: [
    { field: 'description' as const, type: 'contains' as const, value: '' }
  ] as RuleCondition[],
  action_category_id: null as string | null,
  action_merchant_name: '',
  apply_to_existing: false,
})

const matchFieldOptions = [
  { label: 'Description', value: 'description' },
  { label: 'Merchant Name', value: 'merchant_name' },
  { label: 'Amount', value: 'amount' },
  { label: 'Transaction Type', value: 'type' },
]

const textMatchTypeOptions = [
  { label: 'Contains', value: 'contains' },
  { label: 'Starts With', value: 'starts_with' },
  { label: 'Exact Match', value: 'exact' },
]

const amountMatchTypeOptions = [
  { label: 'Greater than', value: 'greater_than' },
  { label: 'Less than', value: 'less_than' },
]

function getMatchTypeOptions(field: string) {
  return field === 'amount' ? amountMatchTypeOptions : textMatchTypeOptions
}

const categoryOptions = computed(() => {
  const options = props.categories.map(c => {
    let label = c.name
    let sortName = c.name
    if (c.parent_id) {
      const parent = props.categories.find(p => p.id === c.parent_id)
      if (parent) {
        label = `${parent.name} > ${c.name}`
        sortName = `${parent.name} ${c.name}`
      }
    }
    return {
      label: `${c.kind === 'income' ? '🟢' : '🔴'} ${label}`,
      value: c.id,
      kind: c.kind,
      sortName: sortName.toLowerCase()
    }
  })

  options.sort((a, b) => {
    if (a.kind !== b.kind) {
      return a.kind === 'expense' ? -1 : 1
    }
    return a.sortName.localeCompare(b.sortName)
  })

  return [
    { label: '(No category change)', value: '' },
    ...options
  ]
})

watch(() => [props.editingRule, props.prefillData], ([rule, prefill]) => {
  if (rule) {
    isEditing.value = true
    const r = rule as AutomationRule
    formValue.value = {
      name: r.name || '',
      priority: r.priority,
      conditions: r.conditions.length > 0 ? JSON.parse(JSON.stringify(r.conditions)) : [{ field: 'description', type: 'contains', value: '' }],
      action_category_id: r.action_category_id,
      action_merchant_name: r.action_merchant_name || '',
      apply_to_existing: r.apply_to_existing
    }
  } else if (prefill) {
    isEditing.value = false
    const p = prefill as any

    // Adapt legacy prefill format if conditions array is missing
    let conditions = p.conditions
    if (!conditions && p.match_field) {
      conditions = [{
        field: p.match_field,
        type: p.match_type || 'contains',
        value: p.match_value || ''
      }]
    }

    formValue.value = {
      name: p.name || '',
      priority: p.priority || 0,
      conditions: conditions ? JSON.parse(JSON.stringify(conditions)) : [{ field: 'description', type: 'contains', value: '' }],
      action_category_id: p.action_category_id || null,
      action_merchant_name: p.action_merchant_name || '',
      apply_to_existing: p.apply_to_existing || false
    }
  } else {
    resetForm()
  }
}, { immediate: true })

function resetForm() {
  isEditing.value = false
  formValue.value = {
    name: '',
    priority: 0,
    conditions: [{ field: 'description', type: 'contains', value: '' }],
    action_category_id: null,
    action_merchant_name: '',
    apply_to_existing: false,
  }
  formRef.value?.restoreValidation()
}

function addCondition() {
  formValue.value.conditions.push({ field: 'description', type: 'contains', value: '' })
}

function removeCondition(index: number) {
  formValue.value.conditions.splice(index, 1)
  if (formValue.value.conditions.length === 0) {
    addCondition()
  }
}

function onFieldChange(cond: RuleCondition) {
  // Reset type if incompatible
  if (cond.field === 'amount') {
    cond.type = 'greater_than'
    cond.value = 0
  } else if (cond.field === 'type') {
    cond.type = 'exact'
    cond.value = 'expense'
  } else if (['greater_than', 'less_than'].includes(cond.type)) {
    cond.type = 'contains'
    cond.value = ''
  }
}

async function handleSubmit() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }

  // Basic validation for conditions
  const validConditions = formValue.value.conditions.filter(c => c.value !== null && c.value !== '')
  if (validConditions.length === 0) {
    alert('At least one valid condition is required.')
    return
  }

  // Ensure at least one action is specified
  if (!formValue.value.action_category_id && !formValue.value.action_merchant_name.trim()) {
    alert('You must specify either a category or a merchant name to set.')
    return
  }

  const input = {
    name: formValue.value.name.trim() || null,
    priority: formValue.value.priority || 0,
    conditions: formValue.value.conditions,
    action_category_id: formValue.value.action_category_id,
    action_merchant_name: formValue.value.action_merchant_name.trim() || null,
    apply_to_existing: formValue.value.apply_to_existing
  }

  // Check for duplicates
  const allRules = await rulesRepo.list()
  const duplicate = findDuplicateRule(allRules, input, props.editingRule?.id)

  if (duplicate) {
    dialog.warning({
      title: 'Functional Duplicate Detected',
      content: `Another rule ("${duplicate.name || 'Unnamed'}") already uses these exact same conditions and actions. Creating this may cause redundant automation. Do you want to proceed?`,
      positiveText: 'Create Anyway',
      negativeText: 'Cancel',
      onPositiveClick: () => {
        emit('submit', input)
      }
    })
  } else {
    emit('submit', input)
  }
}
</script>

<template>
  <div class="rule-form">
    <NH3 style="margin-top: 0">
      {{ isEditing ? 'Edit Rule' : 'New Rule' }}
    </NH3>
    <NForm
      ref="formRef"
      :model="formValue"
      label-placement="top"
      size="small"
    >
      <div class="grid-2">
        <NFormItem label="Rule Name (Optional)">
          <NInput v-model:value="formValue.name" placeholder="e.g. Coles Groceries" />
        </NFormItem>
        <NFormItem label="Priority">
          <NInputNumber v-model:value="formValue.priority" :min="0" :max="999" />
          <template #feedback>Higher priority runs first</template>
        </NFormItem>
      </div>

      <div class="section-title">If transaction matches ALL conditions...</div>
      
      <div v-for="(cond, index) in formValue.conditions" :key="index" class="condition-row">
        <div v-if="index > 0" class="and-label">AND</div>
        <div class="grid-3-actions">
          <NFormItem label="Field">
            <NSelect 
              v-model:value="cond.field" 
              :options="matchFieldOptions" 
              @update:value="onFieldChange(cond)"
            />
          </NFormItem>
          <NFormItem label="Condition">
            <NSelect v-model:value="cond.type" :options="getMatchTypeOptions(cond.field)" />
          </NFormItem>
          <NFormItem :label="cond.field === 'amount' ? 'Value ($)' : 'Text'">
            <NInputNumber 
              v-if="cond.field === 'amount'" 
              v-model:value="(cond.value as any)" 
              placeholder="0.00" 
              style="width: 100%"
              :show-button="false"
            />
            <NSelect 
              v-else-if="cond.field === 'type'" 
              v-model:value="(cond.value as any)" 
              :options="[
                { label: 'Expense', value: 'expense' },
                { label: 'Income', value: 'income' },
                { label: 'Transfer', value: 'transfer' },
                { label: 'Loan Payment', value: 'loan_payment' }
              ]" 
            />
            <NInput 
              v-else 
              v-model:value="(cond.value as any)" 
              placeholder="Match value..." 
            />
          </NFormItem>
          <div class="row-actions">
            <NButton 
              circle 
              quaternary 
              type="error" 
              :disabled="formValue.conditions.length <= 1"
              @click="removeCondition(index)"
            >
              <template #icon><NIcon><TrashOutline /></NIcon></template>
            </NButton>
          </div>
        </div>
      </div>

      <NButton dashed block style="margin-top: 8px" @click="addCondition">
        <template #icon><NIcon><AddOutline /></NIcon></template>
        Add Condition
      </NButton>

      <div class="section-title">Then automatically set...</div>
      <div class="grid-2">
        <NFormItem label="Category">
          <NSelect v-model:value="formValue.action_category_id" :options="categoryOptions" />
        </NFormItem>
        <NFormItem label="Merchant Name">
          <NInput v-model:value="formValue.action_merchant_name" placeholder="Change merchant to..." />
        </NFormItem>
      </div>

      <NSpace style="margin-top: 16px" justify="end">
        <NButton @click="emit('cancel')">Cancel</NButton>
        <NButton type="primary" @click="handleSubmit">
          {{ isEditing ? 'Save Changes' : 'Create Rule' }}
        </NButton>
      </NSpace>
    </NForm>
  </div>
</template>

<style scoped>
.rule-form {
  padding: 16px 0;
}
.grid-2 {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 16px;
}
.grid-3-actions {
  display: grid;
  grid-template-columns: 120px 140px 1fr 40px;
  gap: 0 12px;
  align-items: start;
}
.condition-row {
  position: relative;
}
.and-label {
  font-size: 0.65rem;
  font-weight: 800;
  color: #18a058;
  background: #e7f5ee;
  padding: 2px 6px;
  border-radius: 4px;
  display: inline-block;
  margin-bottom: 8px;
  letter-spacing: 0.05em;
}
.row-actions {
  padding-top: 26px;
}
.section-title {
  font-weight: 600;
  font-size: 0.85rem;
  color: #666;
  margin: 16px 0 8px;
  border-bottom: 1px solid #eee;
  padding-bottom: 4px;
}
</style>
