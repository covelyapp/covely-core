<script setup lang="ts">
import { ref, h, watch } from 'vue'
import {
  NModal,
  NDataTable,
  NButton,
  NPopconfirm,
  NSpace
} from 'naive-ui'
import { createImportBatchesRepo } from './importBatchesRepo'
import type { ImportBatch } from './importBatchesRepo'

const props = defineProps<{
  show: boolean
}>()

const emit = defineEmits<{
  'update:show': [value: boolean]
  'undo-success': []
  'review-batch': [batchId: string]
}>()

const repo = createImportBatchesRepo()
// We handle message internally but wait, useMessage needs an NMessageProvider context.
// In NaiveUI it's safer to use error/status via refs if not sure about NMessageProvider
// The rest of the app might not have useMessage wrapping the router! Let's check `App.vue` or just use standard modal/alert
const errorAlert = ref<string | null>(null)
const successAlert = ref<string | null>(null)

const history = ref<ImportBatch[]>([])
const loading = ref(false)

async function fetchHistory() {
  loading.value = true
  errorAlert.value = null
  try {
    history.value = await repo.list()
  } catch (error: any) {
    errorAlert.value = error.message || 'Failed to fetch import history'
  } finally {
    loading.value = false
  }
}

watch(
  () => props.show,
  (newVal) => {
    if (newVal) {
      errorAlert.value = null
      successAlert.value = null
      fetchHistory()
    }
  }
)

async function handleUndo(batchId: string) {
  errorAlert.value = null
  successAlert.value = null
  try {
    loading.value = true
    await repo.remove(batchId)
    successAlert.value = 'Successfully reverted import'
    await fetchHistory()
    emit('undo-success')
  } catch (error: any) {
    errorAlert.value = error.message || 'Failed to revert import'
  } finally {
    loading.value = false
  }
}

const columns = [
  {
    title: 'Date',
    key: 'imported_at',
    render(row: ImportBatch) {
      return new Date(row.imported_at).toLocaleString()
    }
  },
  {
    title: 'Source',
    key: 'source_name'
  },
  {
    title: 'File Name',
    key: 'file_name'
  },
  {
    title: 'Rows Imported',
    key: 'row_count'
  },
  {
    title: 'Actions',
    key: 'actions',
    render(row: ImportBatch) {
      return h(NSpace, {}, () => [
        h(
          NButton,
          {
            size: 'small',
            type: 'info',
            tertiary: true,
            onClick: () => {
              emit('review-batch', row.id)
              emit('update:show', false)
            }
          },
          { default: () => 'Review' }
        ),
        h(
          NPopconfirm,
          {
            onPositiveClick: () => handleUndo(row.id)
          },
          {
            trigger: () => h(NButton, { size: 'small', type: 'error', tertiary: true }, { default: () => 'Undo' }),
            default: () => 'Are you sure you want to undo this import? All transactions from this batch will be permanently deleted.'
          }
        )
      ])
    }
  }
]

function handleUpdateShow(value: boolean) {
  emit('update:show', value)
}
</script>

<template>
  <NModal
    :show="show"
    preset="card"
    title="Import History"
    style="width: 800px; max-width: 90vw;"
    @update:show="handleUpdateShow"
  >
    <div v-if="errorAlert" style="margin-bottom: 16px; color: red;">{{ errorAlert }}</div>
    <div v-if="successAlert" style="margin-bottom: 16px; color: green;">{{ successAlert }}</div>
    
    <NDataTable
      :columns="columns"
      :data="history"
      :loading="loading"
      :bordered="false"
      size="small"
      :pagination="{ pageSize: 10 }"
    />
  </NModal>
</template>
