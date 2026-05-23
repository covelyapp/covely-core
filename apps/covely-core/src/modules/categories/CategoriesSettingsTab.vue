<script setup lang="ts">
import { ref, computed, onMounted, h } from 'vue'
import {
  NDataTable,
  NButton,
  NSpace,
  NTag,
  NModal,
  NSelect,
  useMessage,
  type DataTableColumns,
} from 'naive-ui'
import { createCategoriesRepo, type Category, type CreateCategoryInput, type UpdateCategoryInput } from './categoriesRepo'
import CategoryForm from './CategoryForm.vue'
import { useAccountRefresh } from '@/composables/useAccountRefresh'

const repo = createCategoriesRepo()
const { triggerAccountRefresh } = useAccountRefresh()
const message = useMessage()

const categories = ref<Category[]>([])
const loading = ref(false)

const showFormModal = ref(false)
const editingCategory = ref<Category | null>(null)

// ── Replace Modal State ──
const showReplaceModal = ref(false)
const deletingCategory = ref<Category | null>(null)
const replaceCategoryId = ref<string | null>(null)

async function loadData() {
  loading.value = true
  categories.value = await repo.list()
  loading.value = false
}

onMounted(loadData)

// ── Tree Data Transformation ──
type CategoryTreeNode = Category & { children?: CategoryTreeNode[] }

const treeData = computed<CategoryTreeNode[]>(() => {
  const map: Record<string, CategoryTreeNode> = {}
  const roots: CategoryTreeNode[] = []

  // Initialize map
  categories.value.forEach((c) => {
    map[c.id] = { ...c, children: [] }
  })

  // Build tree
  categories.value.forEach((c) => {
    if (c.parent_id && map[c.parent_id]) {
      map[c.parent_id].children!.push(map[c.id])
    } else {
      roots.push(map[c.id])
    }
  })

  // Clean empty children arrays so naive ui doesn't render empty expanders
  function removeEmptyChildren(nodes: CategoryTreeNode[]) {
    nodes.forEach(n => {
      if (n.children && n.children.length === 0) {
        delete n.children
      } else if (n.children) {
        removeEmptyChildren(n.children)
      }
    })
  }
  removeEmptyChildren(roots)

  return roots
})

const replaceOptions = computed(() => {
  if (!deletingCategory.value) return []
  return [
    { label: 'Clear Category (Uncategorised)', value: 'null' },
    ...categories.value
      .filter((c) => c.id !== deletingCategory.value!.id && c.kind === deletingCategory.value!.kind)
      .map((c) => ({ label: c.name, value: c.id }))
  ]
})


// ── Actions ──
function handleAdd() {
  editingCategory.value = null
  showFormModal.value = true
}

function handleEdit(cat: Category) {
  editingCategory.value = cat
  showFormModal.value = true
}

async function handleFormSubmit(data: CreateCategoryInput | UpdateCategoryInput) {
  try {
    if (editingCategory.value) {
      await repo.update(editingCategory.value.id, data as UpdateCategoryInput)
      message.success('Category updated')
    } else {
      await repo.create(data as CreateCategoryInput)
      message.success('Category created')
    }
    showFormModal.value = false
    triggerAccountRefresh()
    await loadData()
  } catch (e: any) {
    message.error(e.message || String(e))
  }
}

async function handleDeleteClick(cat: Category) {
  try {
    // Check if it has children
    const childCount = await repo.getChildCategoryCount(cat.id)
    if (childCount > 0) {
      message.error('Cannot delete: Category has subcategories. Reassign or delete them first.')
      return
    }

    const tCount = await repo.getTransactionCount(cat.id)
    if (tCount > 0) {
      deletingCategory.value = cat
      replaceCategoryId.value = null
      showReplaceModal.value = true
    } else {
      await repo.remove(cat.id)
      message.success('Category deleted')
      triggerAccountRefresh()
      await loadData()
    }
  } catch (e: any) {
    message.error(e.message || String(e))
  }
}

async function handleReplaceSubmit() {
  if (!deletingCategory.value || replaceCategoryId.value === null) return
  try {
    const target = replaceCategoryId.value === 'null' ? null : replaceCategoryId.value
    await repo.remove(deletingCategory.value.id, target)
    message.success('Category replaced and deleted')
    showReplaceModal.value = false
    deletingCategory.value = null
    triggerAccountRefresh()
    await loadData()
  } catch (e: any) {
    message.error(e.message || String(e))
  }
}

const columns = computed<DataTableColumns<CategoryTreeNode>>(() => [
  {
    title: 'Name',
    key: 'name',
    width: 250,
  },
  {
    title: 'Kind',
    key: 'kind',
    width: 120,
    render(row) {
      const typeMap: any = { expense: 'error', income: 'success', transfer: 'info' }
      return h(
        NTag,
        { type: typeMap[row.kind], size: 'small', round: true },
        { default: () => row.kind.charAt(0).toUpperCase() + row.kind.slice(1) }
      )
    }
  },
  {
    title: 'Actions',
    key: 'actions',
    width: 150,
    align: 'right',
    render(row) {
      return h(NSpace, { justify: 'end', size: 'small' }, () => [
        h(NButton, { size: 'small', onClick: () => handleEdit(row) }, { default: () => 'Edit' }),
        h(NButton, { size: 'small', type: 'error', ghost: true, onClick: () => handleDeleteClick(row) }, { default: () => 'Delete' })
      ])
    }
  }
])
</script>

<template>
  <div class="categories-settings">
    <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 16px;">
      <div style="color: #666">Organise your income and expenses into hierarchies.</div>
      <NButton type="primary" @click="handleAdd">Add Category</NButton>
    </div>

    <NDataTable
      :columns="columns"
      :data="treeData"
      :loading="loading"
      :row-key="row => row.id"
      default-expand-all
      bordered
      size="small"
    />

    <!-- Edit/Add Modal -->
    <NModal
      v-model:show="showFormModal"
      preset="card"
      :title="editingCategory ? 'Edit Category' : 'New Category'"
      style="width: 400px"
    >
      <CategoryForm
        :categories="categories"
        :editing-category="editingCategory"
        @submit="handleFormSubmit"
        @cancel="showFormModal = false"
      />
    </NModal>

    <!-- Replace/Delete Modal -->
    <NModal
      v-model:show="showReplaceModal"
      preset="card"
      title="Replace Category"
      style="width: 400px"
    >
      <p style="margin-top: 0">
        <b>{{ deletingCategory?.name }}</b> has associated transactions. 
        Where should they be moved?
      </p>
      <NSelect
        v-model:value="replaceCategoryId"
        :options="replaceOptions"
        placeholder="Select replacement category"
      />
      <template #footer>
        <NSpace justify="end">
          <NButton @click="showReplaceModal = false">Cancel</NButton>
          <NButton type="error" :disabled="replaceCategoryId === null" @click="handleReplaceSubmit">
            Move & Delete
          </NButton>
        </NSpace>
      </template>
    </NModal>
  </div>
</template>

<style scoped>
.categories-settings {
  max-width: 800px;
}
</style>
