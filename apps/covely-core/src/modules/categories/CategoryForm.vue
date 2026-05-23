<script setup lang="ts">
import { ref, watch, computed } from 'vue'
import type { Category, CreateCategoryInput, UpdateCategoryInput } from './categoriesRepo'
import {
  NForm,
  NFormItem,
  NInput,
  NSelect,
  NButton,
  NCheckbox,
  NSpace,
  type FormRules,
  type FormInst,
} from 'naive-ui'

const props = defineProps<{
  editingCategory: Category | null
  categories: Category[]
}>()

const emit = defineEmits<{
  submit: [data: CreateCategoryInput | UpdateCategoryInput]
  cancel: []
}>()

const formRef = ref<FormInst | null>(null)
const isEditing = ref(false)

const formValue = ref({
  name: '',
  kind: 'expense' as 'income' | 'expense' | 'transfer',
  parent_id: null as string | null,
  is_excluded_from_reports: false,
  rollover_enabled: false,
  rollover_cap: '0.0000',
})

const rules: FormRules = {
  name: [{ required: true, message: 'Name is required', trigger: ['input', 'blur'] }],
  kind: [{ required: true, message: 'Kind is required', trigger: ['change', 'blur'] }],
}

const kindOptions = [
  { label: 'Expense', value: 'expense' },
  { label: 'Income', value: 'income' },
  { label: 'Transfer', value: 'transfer' },
]

// Allow selecting parent categories (only same kind, and cannot be itself, and cannot be a child of itself - though we only have 2 levels so just prevent selecting itself or a subcategory)
const parentOptions = computed(() => {
  return [
    { label: 'None (Top Level)', value: null },
    ...props.categories
      .filter((c) => {
        // Must be same kind
        if (c.kind !== formValue.value.kind) return false
        // Prevent setting itself as parent
        if (props.editingCategory && c.id === props.editingCategory.id) return false
        // Prevent nesting more than 1 level (can't select a category that already has a parent)
        if (c.parent_id !== null) return false
        return true
      })
      .map((c) => ({ label: c.name, value: c.id }))
  ]
})

// Auto-clear parent if kind changes
watch(() => formValue.value.kind, () => {
  formValue.value.parent_id = null
})

watch(
  () => props.editingCategory,
  (cat) => {
    if (cat) {
      isEditing.value = true
      formValue.value = {
        name: cat.name,
        kind: cat.kind,
        parent_id: cat.parent_id,
        is_excluded_from_reports: cat.is_excluded_from_reports,
        rollover_enabled: cat.rollover_enabled,
        rollover_cap: cat.rollover_cap,
      }
    } else {
      isEditing.value = false
      formValue.value = {
        name: '',
        kind: 'expense',
        parent_id: null,
        is_excluded_from_reports: false,
        rollover_enabled: false,
        rollover_cap: '0.0000',
      }
      formRef.value?.restoreValidation()
    }
  },
  { immediate: true }
)

async function handleSubmit() {
  try {
    await formRef.value?.validate()
  } catch {
    return
  }

  emit('submit', {
    name: formValue.value.name.trim(),
    kind: formValue.value.kind,
    parent_id: formValue.value.parent_id,
    is_excluded_from_reports: formValue.value.is_excluded_from_reports,
    rollover_enabled: formValue.value.rollover_enabled,
    rollover_cap: formValue.value.rollover_cap,
  })
}

function handleCancel() {
  formRef.value?.restoreValidation()
  emit('cancel')
}
</script>

<template>
  <NForm
    ref="formRef"
    :model="formValue"
    :rules="rules"
    label-placement="top"
    size="small"
  >
    <NFormItem label="Name" path="name" required>
      <NInput v-model:value="formValue.name" placeholder="e.g. Groceries" />
    </NFormItem>

    <NFormItem label="Kind" path="kind" required>
      <NSelect v-model:value="formValue.kind" :options="kindOptions" :disabled="isEditing" />
      <span v-if="isEditing" style="font-size: 12px; color: #999; margin-left: 8px;">(Kind cannot be changed after creation)</span>
    </NFormItem>

    <NFormItem label="Parent Category" path="parent_id">
      <NSelect v-model:value="formValue.parent_id" :options="(parentOptions as any)" clearable />
    </NFormItem>

    <NFormItem>
      <NCheckbox v-model:checked="formValue.is_excluded_from_reports">
        Exclude from Spending Reports
      </NCheckbox>
      <div style="font-size: 12px; color: #999; margin-top: 4px;">
        Transactions in this category will not be counted in the total spending or income overview.
      </div>
    </NFormItem>

    <NFormItem v-if="formValue.kind === 'expense'">
      <NSpace vertical :size="4">
        <NCheckbox v-model:checked="formValue.rollover_enabled">
          Enable Budget Rollover
        </NCheckbox>
        <div style="font-size: 12px; color: #999;">
          Carry unused budget amounts from previous months into the next month.
        </div>
      </NSpace>
    </NFormItem>

    <NFormItem v-if="formValue.rollover_enabled" label="Rollover Cap (Optional)" path="rollover_cap">
      <NInput v-model:value="formValue.rollover_cap" placeholder="0.00" />
      <template #feedback>
        Maximum amount that can be rolled over. Set to 0.00 for no cap.
      </template>
    </NFormItem>

    <NSpace style="margin-top: 24px; justify-content: flex-end">
      <NButton @click="handleCancel">Cancel</NButton>
      <NButton type="primary" @click="handleSubmit">
        {{ isEditing ? 'Save Changes' : 'Create Category' }}
      </NButton>
    </NSpace>
  </NForm>
</template>
