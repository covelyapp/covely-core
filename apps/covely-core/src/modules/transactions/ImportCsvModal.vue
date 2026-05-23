<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { ref, computed, h, watch } from 'vue'
import {
  NSteps,
  NStep,
  NForm,
  NFormItem,
  NSelect,
  NSwitch,
  NButton,
  NSpace,
  NDivider,
  NUpload,
  NText,
  NAlert,
  NDataTable,
  NTag,
  NModal,
  NCard,
  NInput,
  NCheckbox
} from 'naive-ui'
import type { UploadFileInfo, DataTableColumns } from 'naive-ui'
import Papa from 'papaparse'
import type { Account } from '@/modules/accounts/accountsRepo'
import { createImportTemplatesRepo, type ImportTemplate } from './importTemplatesRepo'
import {
  parseAndPreviewCsv,
  commitImport,
  type CsvMapping,
  type ParseCsvOptions,
  type PreviewCsvResult,
  type AmountSignConvention
} from './importCsvService'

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
const hasHeaderRow = ref(true)
const delimiter = ref(',')
const dateFormat = ref('YYYY-MM-DD')
const amountSignConvention = ref<AmountSignConvention>('single-signed')
const skipDuplicates = ref(true)
const skipFuzzyDuplicates = ref(true)

// Templates State
const templatesRepo = createImportTemplatesRepo()
const savedTemplates = ref<ImportTemplate[]>([])
const selectedTemplateId = ref<string | null>(null)
const templateNameInput = ref('')
const showSaveTemplateModal = ref(false)

// Step 2 State
const csvColumns = ref<string[]>([])
const sampleRow = ref<string[]>([])
const mapping = ref<CsvMapping>({
  dateColumn: '',
  amountColumn: '',
  debitColumn: '',
  creditColumn: '',
  descriptionColumn: '',
  merchantColumn: '',
  categoryColumn: '',
  notesColumn: '',
  externalRefColumn: '',
})

// Step 3 State
const previewResult = ref<PreviewCsvResult | null>(null)

async function loadTemplates() {
  savedTemplates.value = await templatesRepo.list()
}

watch(() => props.show, (newShow) => {
  if (newShow) {
    loadTemplates()
    if (props.defaultAccountId) {
      selectedAccountId.value = props.defaultAccountId
    }
  }
})

// ── Computed ───────────────────────────────────────────────────────────────
const accountOptions = computed(() =>
  props.accounts.filter(a => a.is_archived === 0).map(a => ({ label: `${a.name} (${a.currency_code})`, value: a.id }))
)
const delimiterOptions = [
  { label: 'Comma (,)', value: ',' },
  { label: 'Semicolon (;)', value: ';' },
  { label: 'Tab', value: '\t' },
  { label: 'Pipe (|)', value: '|' },
]
const dateFormatOptions = [
  { label: 'YYYY-MM-DD (e.g. 2026-04-11)', value: 'YYYY-MM-DD' },
  { label: 'DD/MM/YYYY (e.g. 11/04/2026)', value: 'DD/MM/YYYY' },
  { label: 'MM/DD/YYYY (e.g. 04/11/2026)', value: 'MM/DD/YYYY' },
  { label: 'DD MMM YY (e.g. 10 Apr 26)', value: 'DD MMM YY' },
]
const amountSignOptions = computed(() => [
  { label: t('settings.tabs.currency') + ' (Signed)', value: 'single-signed' },
  { label: t('transactions.import.debit_label') + ' / ' + t('transactions.import.credit_label'), value: 'debit-credit-columns' },
  { label: 'Separate In/Out Columns (Both Positive usually)', value: 'separate-in-out' },
])

const templateOptions = computed(() => {
  return savedTemplates.value.map(t => ({ label: t.name, value: t.id }))
})

const columnOptions = computed(() => {
  return csvColumns.value.map((c, i) => {
    if (!hasHeaderRow.value && sampleRow.value[i] !== undefined) {
      let sample = String(sampleRow.value[i]).trim()
      if (sample.length > 20) sample = sample.substring(0, 20) + '...'
      return { label: `${c} (e.g. ${sample || 'empty'})`, value: c }
    }
    return { label: c, value: c }
  })
})

// ── Table Config ───────────────────────────────────────────────────────────
const previewColumns = computed<DataTableColumns>(() => [
  {
    title: t('transactions.import.status_col'),
    key: 'status',
    width: 140,
    render(row: any) {
      if (row.isDuplicate) return h(NTag, { type: 'error' }, { default: () => t('transactions.import.exact_dupe_tag') })
      if (row.isDuplicateFuzzy) {
        return h(NSpace, { align: 'center', size: 4 }, () => [
          h(NTag, { type: 'warning' }, { default: () => t('transactions.import.fuzzy_dupe_tag') }),
          h(NCheckbox, { 
            checked: !row.isDuplicateFuzzy, 
            'onUpdate:checked': (v: boolean) => {
               // Checking means "we want to import it", so it's NOT a duplicate fuzzy anymore
               row.isDuplicateFuzzy = !v
               // Fix the valid counts temporarily (won't update the top card magically unless we make it reactive, but good enough)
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
  { title: t('common.date'), key: 'mapped.occurred_on', render: (row: any) => row.mapped?.occurred_on || '-' },
  { title: t('common.category'), key: 'mapped.category_id', render: (row: any) => row.mapped?.category_id ? h(NTag, { size: 'small', type: 'info' }, { default: () => t('transactions.import.assigned_tag') }) : '-' },
  { title: t('common.amount'), key: 'mapped.amount', render: (row: any) => row.mapped?.amount !== undefined ? Number(row.mapped.amount).toFixed(2) : '-' },
  { title: t('common.description'), key: 'mapped.description', render: (row: any) => row.mapped?.description || '-' },
  {
    title: t('transactions.import.errors_col'),
    key: 'errors',
    render(row: any) {
      if (row.errors && row.errors.length > 0) {
        return h(NText, { type: 'error' }, { default: () => row.errors.join(', ') })
      }
      return null
    }
  }
])

// ── Handlers ───────────────────────────────────────────────────────────────

function resetModal() {
  currentStep.value = 1
  errorMsg.value = null
  selectedAccountId.value = ''
  fileList.value = []
  fileText.value = ''
  fileName.value = ''
  csvColumns.value = []
  sampleRow.value = []
  previewResult.value = null
  selectedTemplateId.value = null
  templateNameInput.value = ''
  if (props.defaultAccountId) {
    selectedAccountId.value = props.defaultAccountId
  }
}

const handleBeforeUpload = async (data: { file: UploadFileInfo, fileList: UploadFileInfo[] }) => {
  const file = data.file.file
  if (file) {
    if (!file.name.toLowerCase().endsWith('.csv')) {
      errorMsg.value = t('transactions.import.validation.file_type_err')
      return false
    }
    errorMsg.value = null
    fileName.value = file.name
    const reader = new FileReader()
    reader.onload = (e) => {
      const text = (e.target?.result as string) || ''
      fileText.value = text

      // Auto-detect header
      const cleanCsvText = text.trim().replace(/^\uFEFF/g, '')
      const parseParams = Papa.parse<string[]>(cleanCsvText, {
        header: false,
        delimiter: delimiter.value,
        skipEmptyLines: true,
        preview: 1
      })
      if (parseParams.data.length > 0) {
        const firstRow = parseParams.data[0]
        const hasDate = firstRow.some(cell => String(cell).match(/\d{1,4}[-/\.]\d{1,2}[-/\.]\d{1,4}/))
        const hasNumber = firstRow.some(cell => {
          const s = String(cell).trim().replace(/[,]/g, '')
          return s !== '' && !isNaN(Number(s))
        })
        if (hasDate || hasNumber) {
          hasHeaderRow.value = false
        } else {
          hasHeaderRow.value = true
        }
      }
    }
    reader.readAsText(file)
  }
  return true
}

function goNextToMapping() {
  if (!selectedAccountId.value) {
    errorMsg.value = t('transactions.import.validation.acc_req')
    return
  }
  if (!fileText.value) {
    errorMsg.value = t('transactions.import.validation.file_req')
    return
  }

  // Preview first row to get columns
  const cleanCsvText = fileText.value.trim().replace(/^\uFEFF/g, '')
  const parseParams = Papa.parse<string[]>(cleanCsvText, {
    header: false,
    delimiter: delimiter.value,
    skipEmptyLines: true,
    preview: 1
  })

  if (parseParams.errors.length > 0) {
    errorMsg.value = t('transactions.import.validation.parse_err', { error: parseParams.errors[0].message })
    return
  }
  
  if (parseParams.data.length === 0) {
    errorMsg.value = t('transactions.import.validation.empty_err')
    return
  }

  const firstRow = parseParams.data[0]
  sampleRow.value = firstRow

  if (hasHeaderRow.value) {
    csvColumns.value = firstRow
  } else {
    csvColumns.value = firstRow.map((_, i) => `Column ${i + 1}`)
  }

  errorMsg.value = null
  currentStep.value = 2
}

async function goNextToPreview() {
  if (!mapping.value.dateColumn) {
    errorMsg.value = t('transactions.import.validation.date_map_req')
    return
  }
  if (!mapping.value.descriptionColumn) {
    errorMsg.value = t('transactions.import.validation.desc_map_req')
    return
  }
  if (amountSignConvention.value === 'single-signed' && !mapping.value.amountColumn) {
    errorMsg.value = t('transactions.import.validation.amt_map_req')
    return
  }
  if (amountSignConvention.value !== 'single-signed' && (!mapping.value.debitColumn && !mapping.value.creditColumn)) {
    errorMsg.value = t('transactions.import.validation.debit_credit_req')
    return
  }

  errorMsg.value = null
  isLoading.value = true

  const options: ParseCsvOptions = {
    accountId: selectedAccountId.value,
    fileName: fileName.value,
    rawCsvText: fileText.value,
    mapping: mapping.value,
    hasHeaderRow: hasHeaderRow.value,
    delimiter: delimiter.value,
    dateFormat: dateFormat.value,
    amountSignConvention: amountSignConvention.value,
    skipDuplicates: skipDuplicates.value,
    skipFuzzyDuplicates: skipFuzzyDuplicates.value,
  }

  try {
    previewResult.value = await parseAndPreviewCsv(options)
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
    const result = await commitImport(selectedAccountId.value, fileName.value, previewResult.value)
    emit('success', result.importBatchId)
    emit('update:show', false)
    resetModal()
  } catch (e: any) {
    errorMsg.value = e.message || String(e)
  } finally {
    isLoading.value = false
  }
}

function applyTemplate(templateId: string) {
  const t = savedTemplates.value.find(x => x.id === templateId)
  if (!t) return
  delimiter.value = t.delimiter
  dateFormat.value = t.date_format
  hasHeaderRow.value = t.has_header_row
  amountSignConvention.value = t.amount_sign_convention
  mapping.value = { ...t.column_mapping }
}

async function saveMappingAsTemplate() {
  if (!templateNameInput.value.trim()) return
  isLoading.value = true
  try {
    await templatesRepo.save({
      name: templateNameInput.value.trim(),
      delimiter: delimiter.value,
      date_format: dateFormat.value,
      has_header_row: hasHeaderRow.value,
      amount_sign_convention: amountSignConvention.value,
      column_mapping: { ...mapping.value }
    })
    await loadTemplates()
    showSaveTemplateModal.value = false
    templateNameInput.value = ''
  } catch (e: any) {
    errorMsg.value = t('transactions.import.validation.template_save_err', { error: e.message || String(e) })
  } finally {
    isLoading.value = false
  }
}
</script>

<template>
  <NModal
    :show="show"
    preset="card"
    :title="$t('transactions.import.csv_title')"
    style="width: 800px; max-width: 95vw;"
    :on-after-leave="resetModal"
    @update:show="$emit('update:show', $event)"
  >
    <NSteps :current="currentStep" style="margin-bottom: 24px">
      <NStep :title="$t('transactions.import.setup')" />
      <NStep :title="$t('transactions.import.mapping')" />
      <NStep :title="$t('transactions.import.preview')" />
    </NSteps>

    <NAlert v-if="errorMsg" type="error" style="margin-bottom: 16px" :show-icon="true">{{ errorMsg }}</NAlert>

    <!-- STEP 1: SETUP -->
    <div v-if="currentStep === 1">
      <NAlert v-if="savedTemplates.length > 0" type="info" style="margin-bottom: 24px">
        <template #header>{{ $t('transactions.import.load_template') }}</template>
        <NSpace align="center" style="margin-top: 8px">
          <NSelect 
            v-model:value="selectedTemplateId" 
            :options="templateOptions" 
            style="width: 250px" 
            :placeholder="$t('transactions.import.select_template')" 
            clearable
          />
          <NButton :disabled="!selectedTemplateId" type="primary" size="small" @click="applyTemplate(selectedTemplateId!)">
            {{ $t('transactions.import.apply_template') }}
          </NButton>
        </NSpace>
      </NAlert>

      <NForm label-placement="left" label-width="150" require-mark-placement="right-hanging">
        <NFormItem :label="$t('transactions.import.target_acc')" required>
          <NSelect v-model:value="selectedAccountId" :options="accountOptions" />
        </NFormItem>
        <NFormItem :label="$t('transactions.import.csv_file')" required>
          <NUpload
            v-model:file-list="fileList"
            accept=".csv,text/csv"
            :default-upload="false"
            :max="1"
            @before-upload="handleBeforeUpload"
          >
            <NButton>{{ $t('transactions.import.select_file') }}</NButton>
          </NUpload>
        </NFormItem>
        <NFormItem :label="$t('transactions.import.header_row')">
           <NSwitch v-model:value="hasHeaderRow" />
        </NFormItem>
        <NFormItem :label="$t('transactions.import.delimiter')">
           <NSelect v-model:value="delimiter" :options="delimiterOptions" />
        </NFormItem>
        <NFormItem :label="$t('transactions.import.date_format')">
           <NSelect v-model:value="dateFormat" :options="dateFormatOptions" />
        </NFormItem>
        <NFormItem :label="$t('transactions.import.amt_format')">
           <NSelect v-model:value="amountSignConvention" :options="amountSignOptions" />
        </NFormItem>
      </NForm>
      
      <NSpace justify="end" style="margin-top: 24px">
        <NButton @click="$emit('update:show', false)">{{ $t('common.cancel') }}</NButton>
        <NButton type="primary" :disabled="!fileText || !selectedAccountId" @click="goNextToMapping">{{ $t('common.next') }}</NButton>
      </NSpace>
    </div>

    <!-- STEP 2: MAPPING -->
    <div v-if="currentStep === 2">
      <NAlert type="info" style="margin-bottom: 16px">
        {{ $t('transactions.import.mapping_desc') }}
      </NAlert>
      <NForm label-placement="left" label-width="150" require-mark-placement="right-hanging">
        <NFormItem :label="$t('common.date')" required>
          <NSelect v-model:value="mapping.dateColumn" :options="columnOptions" clearable />
        </NFormItem>
        
        <template v-if="amountSignConvention === 'single-signed'">
          <NFormItem :label="$t('common.amount')" required>
            <NSelect v-model:value="mapping.amountColumn" :options="columnOptions" clearable />
          </NFormItem>
        </template>
        <template v-else>
          <NFormItem :label="$t('transactions.import.debit_label')">
            <NSelect v-model:value="mapping.debitColumn" :options="columnOptions" clearable />
          </NFormItem>
          <NFormItem :label="$t('transactions.import.credit_label')">
            <NSelect v-model:value="mapping.creditColumn" :options="columnOptions" clearable />
          </NFormItem>
        </template>

        <NFormItem :label="$t('common.description')" required>
          <NSelect v-model:value="mapping.descriptionColumn" :options="columnOptions" clearable />
        </NFormItem>

        <NDivider style="margin: 12px 0"/>
        
        <NFormItem :label="`${$t('common.merchant')} (${$t('dashboard.allocation_detail').split(' ')[1]})`" style="--n-label-width: 150px">
           <!-- Using a simpler way for Optional -->
           <template #label>{{ $t('common.merchant') }} <NText depth="3" style="font-size: 12px">(Optional)</NText></template>
          <NSelect v-model:value="mapping.merchantColumn" :options="columnOptions" clearable />
        </NFormItem>
        <NFormItem path="notesColumn">
          <template #label>{{ $t('common.notes') }} <NText depth="3" style="font-size: 12px">(Optional)</NText></template>
          <NSelect v-model:value="mapping.notesColumn" :options="columnOptions" clearable />
        </NFormItem>
        <NFormItem path="externalRefColumn">
          <template #label>{{ $t('transactions.import.ext_id') }} <NText depth="3" style="font-size: 12px">(Optional)</NText></template>
          <NSelect v-model:value="mapping.externalRefColumn" :options="columnOptions" clearable />
        </NFormItem>
      </NForm>

      <NSpace justify="space-between" style="margin-top: 24px">
        <NButton type="primary" ghost @click="showSaveTemplateModal = true">{{ $t('transactions.import.save_as_template') }}</NButton>
        <NSpace>
          <NButton @click="currentStep = 1">{{ $t('common.back') }}</NButton>
          <NButton type="primary" :loading="isLoading" @click="goNextToPreview">{{ $t('transactions.import.preview_data') }}</NButton>
        </NSpace>
      </NSpace>
    </div>

    <!-- SAVE TEMPLATE DIALOG -->
    <NModal v-model:show="showSaveTemplateModal" preset="dialog" :title="$t('transactions.import.save_template_title')">
      <div style="margin-top: 16px">
        <NInput v-model:value="templateNameInput" :placeholder="$t('transactions.import.template_name_placeholder')" />
        <NText depth="3" style="font-size: 12px; margin-top: 8px; display: block">
          {{ $t('transactions.import.template_desc') }}
        </NText>
      </div>
      <template #action>
        <NSpace>
          <NButton @click="showSaveTemplateModal = false">{{ $t('common.cancel') }}</NButton>
          <NButton type="primary" :disabled="!templateNameInput.trim()" :loading="isLoading" @click="saveMappingAsTemplate">{{ $t('transactions.import.save_template_btn') }}</NButton>
        </NSpace>
      </template>
    </NModal>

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
          {{ $t('transactions.import.invalid') }}: <NText type="error" strong>{{ previewResult.invalidCount }}</NText>
        </NCard>
        <NCard size="small" embedded>
          {{ $t('transactions.import.fuzzy_dupes') }}: <NText type="warning" strong>{{ previewResult.fuzzyDuplicateCount }}</NText>
        </NCard>
        <NCard size="small" embedded>
          {{ $t('transactions.import.exact_dupes') }}: <NText type="error" strong>{{ previewResult.duplicateCount }}</NText>
        </NCard>
      </NSpace>
      
      <NDataTable
        :columns="previewColumns"
        :data="previewResult.parsedRows.slice(0, 50)"
        :max-height="300"
        size="small"
        striped
      />
      
      <NText depth="3" style="font-size: 12px; display: block; margin-top: 8px;">
        {{ $t('transactions.import.preview_limit_note') }}
      </NText>

      <NSpace justify="end" style="margin-top: 24px">
        <NButton :disabled="isLoading" @click="currentStep = 2">{{ $t('common.back') }}</NButton>
        <NButton type="primary" :loading="isLoading" :disabled="previewResult.validCount === 0" @click="doCommit">
          {{ $t('transactions.import.import_rows', { count: previewResult.validCount }) }}
        </NButton>
      </NSpace>
    </div>
  </NModal>
</template>

<style scoped>
</style>
