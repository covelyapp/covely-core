<script setup lang="ts">
import { ref, onMounted, h } from 'vue'
import {
  NButton,
  NDataTable,
  NSpace,
  NTag,
  NModal,
  NText,
  useMessage,
  useDialog,
  NPopconfirm,
} from 'naive-ui'
import { createAutomationRulesRepo, type AutomationRule } from './automationRulesRepo'
import { createCategoriesRepo, type Category } from '@/modules/categories/categoriesRepo'
import { applyRuleToExisting } from '@/services/rulesEngineService'
import { useSubscription } from '@/services/subscriptionService'
import AutomationRuleForm from './AutomationRuleForm.vue'

const rulesRepo = createAutomationRulesRepo()
const categoriesRepo = createCategoriesRepo()
const message = useMessage()
const dialog = useDialog()
const { isPro } = useSubscription()

const rules = ref<AutomationRule[]>([])
const categories = ref<Category[]>([])
const loading = ref(false)

const showFormModal = ref(false)
const editingRule = ref<AutomationRule | null>(null)

async function loadData() {
  loading.value = true
  try {
    categories.value = await categoriesRepo.list()
    rules.value = await rulesRepo.list()
  } finally {
    loading.value = false
  }
}

onMounted(loadData)

function getCategoryName(id: string | null) {
  if (!id) return ''
  const c = categories.value.find(x => x.id === id)
  return c ? c.name : 'Unknown'
}

const columns = [
  { title: 'Priority', key: 'priority', width: 80, align: 'center' as const },
  { title: 'Name', key: 'name', render: (r: AutomationRule) => r.name || h(NText, { depth: 3 }, { default: () => 'Unnamed Rule' }) },
  {
    title: 'Match Pattern',
    key: 'match',
    render(r: AutomationRule) {
      if (!r.conditions || r.conditions.length === 0) return h(NText, { depth: 3 }, { default: () => 'No conditions' })
      return h(NSpace, { align: 'start', size: 4, vertical: true }, () =>
        r.conditions.map((cond, i) =>
          h(NSpace, { align: 'center', size: 4, key: i }, () => [
            i > 0 ? h(NText, { depth: 3, style: { fontSize: '10px' } }, { default: () => 'AND' }) : null,
            h(NTag, { size: 'small', type: 'info' }, { default: () => cond.field === 'description' ? 'Desc' : cond.field === 'amount' ? 'Amount' : 'Merch' }),
            h(NText, { depth: 3, style: { fontSize: '12px' } }, { default: () => cond.type.replace('_', ' ') }),
            h('strong', { style: { fontSize: '12px' } }, `"${cond.value}"`)
          ])
        )
      )
    }
  },
  {
    title: 'Actions',
    key: 'actions',
    render(r: AutomationRule) {
      const actions: any[] = []
      if (r.action_category_id) {
        actions.push(h(NTag, { size: 'small', type: 'success' }, { default: () => `Set Cat: ${getCategoryName(r.action_category_id)}` }))
      }
      if (r.action_merchant_name) {
        actions.push(h(NTag, { size: 'small', type: 'warning' }, { default: () => `Set Merchant: ${r.action_merchant_name}` }))
      }
      return h(NSpace, { size: 4 }, () => actions)
    }
  },
  {
    title: '',
    key: 'buttons',
    width: 280,
    align: 'right' as const,
    render(r: AutomationRule) {
      return h(NSpace, { justify: 'end' }, () => [
        h(NButton, { size: 'small', onClick: () => handleApplyExisting(r) }, { default: () => 'Apply to Existing' }),
        h(NButton, { size: 'small', onClick: () => openEdit(r) }, { default: () => 'Edit' }),
        h(NPopconfirm, {
          onPositiveClick: () => handleDelete(r.id)
        }, {
          default: () => 'Delete this rule?',
          trigger: () => h(NButton, { size: 'small', type: 'error', ghost: true }, { default: () => 'Delete' })
        })
      ])
    }
  }
]

function openCreate() {
  if (!isPro.value && rules.value.length >= 20) {
    dialog.warning({
      title: 'Automation Limit Reached',
      content: 'Free users are limited to 20 automation rules. Upgrade to Pro for unlimited rules and advanced features!',
      positiveText: 'Manage Subscription',
      negativeText: 'Maybe Later',
      onPositiveClick: () => {
        // This is a bit of a hack to switch tabs, but we don't have a global hub here easily
        // Usually we'd emit an event or use a store. 
        message.info('Please navigate to Settings > Subscription to upgrade.')
      }
    })
    return
  }
  editingRule.value = null
  showFormModal.value = true
}

function openEdit(rule: AutomationRule) {
  editingRule.value = rule
  showFormModal.value = true
}

async function handleDelete(id: string) {
  await rulesRepo.remove(id)
  await loadData()
  message.success('Rule deleted')
}

async function handleSubmit(data: any) {
  let savedRule: AutomationRule | null = null
  try {
    if (editingRule.value) {
      savedRule = await rulesRepo.update(editingRule.value.id, data)
      message.success('Rule updated')
    } else {
      savedRule = await rulesRepo.create(data)
      message.success('Rule created')
    }
    showFormModal.value = false
    await loadData()

    // Use a small delay to ensure the modal closing animation doesn't interfere with the dialog
    if (savedRule) {
      const ruleRef = savedRule
      setTimeout(() => {
        dialog.success({
          title: 'Apply Rule to Existing?',
          content: 'Would you like to run this rule against your existing transactions now?',
          positiveText: 'Yes, Apply Now',
          negativeText: 'Later',
          onPositiveClick: () => {
            handleApplyExisting(ruleRef)
          }
        })
      }, 300)
    }
  } catch (e: any) {
    message.error(`Failed to save rule: ${e?.message || e?.toString() || 'Unknown error'}`)
    console.error('Submit error:', e)
  }
}

async function handleApplyExisting(rule: AutomationRule) {
  try {
    const updatedCount = await applyRuleToExisting(rule)
    message.success(`Rule applied successfully. Updated ${updatedCount} existing transactions.`)
  } catch (e: any) {
    message.error(`Failed to apply rule: ${e.message}`)
  }
}
</script>

<template>
  <div class="automation-rules-tab">
    <div class="header">
      <div>
        <NText depth="2">Rules run automatically during CSV imports and manual entry to set categories or rename
          merchants.</NText>
      </div>
      <NButton type="primary" @click="openCreate">Create Rule</NButton>
    </div>

    <NDataTable :columns="columns" :data="rules" :loading="loading" :bordered="true" style="margin-top: 16px" />

    <NModal
v-model:show="showFormModal" preset="card" style="width: 600px"
      :title="editingRule ? 'Edit Automation Rule' : 'New Automation Rule'">
      <AutomationRuleForm
:editing-rule="editingRule" :categories="categories" @submit="handleSubmit"
        @cancel="showFormModal = false" />
    </NModal>
  </div>
</template>

<style scoped>
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
}
</style>
