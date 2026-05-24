<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, computed, h, watch } from 'vue'
import {
  NSteps,
  NStep,
  NForm,
  NFormItem,
  NSelect,
  NButton,
  NSpace,
  NUpload,
  NText,
  NAlert,
  NDataTable,
  NTag,
  NModal,
  NCard,
  NCheckbox
} from 'naive-ui'
import type { UploadFileInfo, DataTableColumns } from 'naive-ui'
import type { Account } from '@/modules/accounts/accountsRepo'
import {
  parseAndPreviewOfx,
  type ParseOfxOptions
} from './importOfxService'
import { commitImport, type PreviewCsvResult } from './importCsvService'

const props = defineProps<{
  show: boolean
  accounts: Account[]
  defaultAccountId?: string
}>()

const emit = defineEmits<{
  'update:show': [boolean]
  'success': [batchId: string]
}>()

const { t } = useI18n()

// ── State ──────────────────────────────────────────────────────────────────
const currentStep = ref(1)
const errorMsg = ref<string | null>(null)
const isLoading = ref(false)

// Step 1 State
const selectedAccountId = ref<string>('')
const fileList = ref<UploadFileInfo[]>([])
const fileText = ref<string>('')
const fileName = ref<string>('')
const skipDuplicates = ref(true)
const skipFuzzyDuplicates = ref(true)

// Step 2 State (Preview)
const previewResult = ref<PreviewCsvResult | null>(null)

watch(() => props.show, (newShow) => {
  if (newShow && props.defaultAccountId) {
    selectedAccountId.value = props.defaultAccountId
  }
})

// ── Computed ───────────────────────────────────────────────────────────────
const accountOptions = computed(() =>
  props.accounts.filter(a => a.is_archived === 0).map(a => ({ label: `${a.name} (${a.currency_code})`, value: a.id }))
)

// ── Table Config ───────────────────────────────────────────────────────────
const previewColumns = computed<DataTableColumns>(() => [
  {
    title: t('transactions.import.status_col'),
    key: 'status',
    width: 140,
    render(row: any) {
      if (row.isDuplicate) return h(NTag, { type: 'error' }, { default: () => t('transactions.import.dupe') })
      if (row.isDuplicateFuzzy) {
        return h(NSpace, { align: 'center', size: 4 }, () => [
          h(NTag, { type: 'warning' }, { default: () => t('transactions.import.fuzzy_dupe_tag') }),
          h(NCheckbox, { 
            checked: !row.isDuplicateFuzzy, 
            'onUpdate:checked': (v: boolean) => {
               row.isDuplicateFuzzy = !v
               if (v) { previewResult.value!.validCount++; previewResult.value!.fuzzyDuplicateCount-- }
               else { previewResult.value!.validCount--; previewResult.value!.fuzzyDuplicateCount++ }
            }
          }, { default: () => t('transactions.import.include_checkbox') })
        ])
      }
      if (!row.isValid) return h(NTag, { type: 'error' }, { default: () => t('transactions.import.error_tag') })
      return h(NTag, { type: 'success' }, { default: () => t('transactions.import.valid_tag') })
    }
  },
  { title: t('common.date'), key: 'date', width: 110, render: (row: any) => row.mapped?.occurred_on || row.mappedInvestment?.occurred_on || '-' },
  { title: t('transactions.import.payee_memo'), key: 'desc', render: (row: any) => row.mapped?.description || row.mappedInvestment?.security_name || '-' },
  { title: t('common.amount'), key: 'amount', width: 100, align: 'right', render: (row: any) => {
      const amt = row.mapped?.amount !== undefined ? row.mapped.amount : row.mappedInvestment?.amount
      return amt !== undefined ? Number(amt).toFixed(2) : '-'
  }},
  { title: t('common.category'), key: 'category', width: 150, render: (row: any) => {
      if (row.isInvestment) return row.mappedInvestment?.type || 'Investment'
      return row.mapped?.category_name || '-'
  }},
  { title: t('transactions.import.ext_id_col'), key: 'ext_id', width: 120, render: (row: any) => row.mapped?.external_ref || '-' },
])

// ── Handlers ───────────────────────────────────────────────────────────────

function resetModal() {
  currentStep.value = 1
  errorMsg.value = null
  selectedAccountId.value = ''
  fileList.value = []
  fileText.value = ''
  fileName.value = ''
  previewResult.value = null
  if (props.defaultAccountId) {
    selectedAccountId.value = props.defaultAccountId
  }
}

  const handleBeforeUpload = async (data: { file: UploadFileInfo, fileList: UploadFileInfo[] }) => {
    const file = data.file.file
    if (file) {
      const lowerName = file.name.toLowerCase()
      if (!lowerName.endsWith('.ofx') && !lowerName.endsWith('.qbo') && !lowerName.endsWith('.qfx')) {
        errorMsg.value = t('transactions.import.validation.ofx_type_err')
        return false
      }
      errorMsg.value = null
    fileName.value = file.name
    const reader = new FileReader()
    reader.onload = (e) => {
      fileText.value = (e.target?.result as string) || ''
    }
    reader.readAsText(file)
  }
  return true
}

async function goNextToPreview() {
  if (!selectedAccountId.value) {
    errorMsg.value = t('transactions.import.validation.acc_req')
    return
  }
  if (!fileText.value) {
    errorMsg.value = t('transactions.import.validation.ofx_req')
    return
  }

  errorMsg.value = null
  isLoading.value = true

  const options: ParseOfxOptions = {
    accountId: selectedAccountId.value,
    fileName: fileName.value,
    rawOfxText: fileText.value,
    skipDuplicates: skipDuplicates.value,
    skipFuzzyDuplicates: skipFuzzyDuplicates.value,
  }

  try {
    previewResult.value = await parseAndPreviewOfx(options)
    currentStep.value = 3
  } catch (e: any) {
    errorMsg.value = e.message || String(e)
  } finally {
    isLoading.value = false
  }
}

async function doCommit() {
  if (!previewResult.value) return
  isLoading.value = true
  try {
    const result = await commitImport(selectedAccountId.value, fileName.value, previewResult.value, 'OFX Import')
    emit('success', result.importBatchId)
    emit('update:show', false)
    resetModal()
  } catch (e: any) {
    errorMsg.value = e.message || String(e)
  } finally {
    isLoading.value = false
  }
}
</script>

<template>
  <NModal
    :show="show"
    preset="card"
    :title="$t('transactions.import.ofx_title')"
    style="width: 900px; max-width: 95vw;"
    :on-after-leave="resetModal"
    @update:show="$emit('update:show', $event)"
  >
    <NSteps :current="currentStep" style="margin-bottom: 24px">
      <NStep :title="$t('transactions.import.setup')" />
      <NStep :title="$t('transactions.import.preview')" />
    </NSteps>

    <NAlert v-if="errorMsg" type="error" style="margin-bottom: 16px" :show-icon="true">{{ errorMsg }}</NAlert>

    <!-- STEP 1: SETUP -->
    <div v-if="currentStep === 1">
      <NAlert type="info" style="margin-bottom: 16px">
        {{ $t('transactions.import.ofx_desc') }}
      </NAlert>
      <NForm label-placement="left" label-width="150">
        <NFormItem :label="$t('transactions.import.target_acc')" required>
          <NSelect v-model:value="selectedAccountId" :options="accountOptions" />
        </NFormItem>
        <NFormItem :label="$t('transactions.import.ofx_file')" required>
          <NUpload
            v-model:file-list="fileList"
            accept=".ofx,.qbo,.qfx"
            :default-upload="false"
            :max="1"
            @before-upload="handleBeforeUpload"
          >
            <NButton>{{ $t('transactions.import.select_ofx') }}</NButton>
          </NUpload>
        </NFormItem>
      </NForm>
      
      <NSpace justify="end" style="margin-top: 24px">
        <NButton @click="$emit('update:show', false)">{{ $t('common.cancel') }}</NButton>
        <NButton type="primary" :disabled="!fileText || !selectedAccountId" :loading="isLoading" @click="goNextToPreview">
          {{ $t('transactions.import.preview_data') }}
        </NButton>
      </NSpace>
    </div>

    <!-- STEP 3: PREVIEW & CONFIRM -->
    <div v-if="currentStep === 3 && previewResult">
      <NSpace align="center" justify="space-around" style="margin-bottom: 16px">
        <NCard size="small" embedded>
          {{ $t('transactions.import.total') }}: <NText strong>{{ previewResult.totalCount }}</NText>
        </NCard>
        <NCard size="small" embedded>
          {{ $t('transactions.import.valid') }}: <NText type="success" strong>{{ previewResult.validCount }}</NText>
        </NCard>
        <NCard size="small" embedded>
          {{ $t('transactions.import.dupes') }}: <NText type="error" strong>{{ previewResult.duplicateCount + previewResult.fuzzyDuplicateCount }}</NText>
        </NCard>
      </NSpace>
      
      <NDataTable
        :columns="previewColumns"
        :data="previewResult.parsedRows.slice(0, 50)"
        :max-height="400"
        size="small"
        striped
      />

      <NSpace justify="end" style="margin-top: 24px">
        <NButton :disabled="isLoading" @click="currentStep = 1">{{ $t('common.back') }}</NButton>
        <NButton type="primary" :loading="isLoading" :disabled="previewResult.validCount === 0" @click="doCommit">
          {{ $t('transactions.import.import_rows', { count: previewResult.validCount }) }}
        </NButton>
      </NSpace>
    </div>
  </NModal>
</template>
