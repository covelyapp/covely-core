<script setup lang="ts">
import { ref, watch, computed, h } from 'vue'
import {
  NModal,
  NTabs,
  NTabPane,
  NDataTable,
  NAlert,
  NButton,
  NStatistic,
  NSpace
} from 'naive-ui'
import { createTransactionsRepo, type Transaction } from './transactionsRepo'
import { createImportBatchesRepo, type ImportBatch } from './importBatchesRepo'
import { createAccountsRepo } from '@/modules/accounts/accountsRepo'
import { createRecurringService } from '@/services/recurringService'
import { BudgetAlertService } from '@/services/BudgetAlertService'
import { useI18n } from 'vue-i18n'
import { usePreferences } from '@/composables/usePreferences'
import { useAccountRefresh } from '@/composables/useAccountRefresh'

const props = defineProps<{
  show: boolean
  batchId: string | null
}>()

const emit = defineEmits<{
  'update:show': [boolean]
  'resolve': [Transaction]
}>()

const { t } = useI18n()
const { isDark } = usePreferences()
const { triggerAccountRefresh } = useAccountRefresh()

const txnRepo = createTransactionsRepo()
const batchRepo = createImportBatchesRepo()
const accountsRepo = createAccountsRepo()

const loading = ref(false)
const batch = ref<ImportBatch | null>(null)

const unmatchedTransfers = ref<Transaction[]>([])
const unsupportedInvestments = ref<Transaction[]>([])
const duplicateCandidates = ref<Transaction[]>([])
const suggestedTransfers = ref<{ importTxn: Transaction; counterpartTxn: Transaction }[]>([])
const accountsList = ref<any[]>([])

const sourceTotal = ref<number | null>(null)
const currentCovelyBalance = ref<number | null>(null)

const hasFlags = computed(() => 
  unmatchedTransfers.value.length > 0 || 
  unsupportedInvestments.value.length > 0 || 
  duplicateCandidates.value.length > 0 ||
  suggestedTransfers.value.length > 0
)

async function loadData() {
  if (!props.batchId) return
  loading.value = true
  try {
    batch.value = await batchRepo.getById(props.batchId)
    if (!batch.value) return

    // Load Candidates
    const candidates = await txnRepo.getReviewCandidates(props.batchId)
    unmatchedTransfers.value = candidates.unmatchedTransfers
    unsupportedInvestments.value = candidates.unsupportedInvestments
    duplicateCandidates.value = candidates.duplicateCandidates
    suggestedTransfers.value = candidates.suggestedTransfers || []

    accountsList.value = await accountsRepo.list()

    // Check Balance Metadata
    if (batch.value.metadata?.source_total) {
      sourceTotal.value = parseFloat(batch.value.metadata.source_total)
      
      // We need to figure out which account this batch belongs to.
      // Easiest way: pull one transaction from the batch.
      const sampleTxn = await txnRepo.list({ import_batch_id: props.batchId, limit: 1 })
      if (sampleTxn.length > 0) {
        const accId = sampleTxn[0].account_id
        const balances = await accountsRepo.listWithBalances(true)
        const matchedAcc = balances.find(a => a.id === accId)
        if (matchedAcc) {
          currentCovelyBalance.value = parseFloat(matchedAcc.current_balance || '0')
        }
      }
    } else {
      sourceTotal.value = null
      currentCovelyBalance.value = null
    }

  } catch (e) {
    console.error('Failed to load review data', e)
  } finally {
    loading.value = false
  }
}

const recurringService = createRecurringService()

async function handleClose() {
  emit('update:show', false)
  // Trigger discovery and reconciliation in background when import is closed
  try {
    await recurringService.reconcilePatterns()
    await recurringService.detectPatterns()
    await BudgetAlertService.checkBudgets()
  } catch (e) {
    console.error('Post-import processing failed', e)
  }
}

watch(() => props.show, (newShow) => {
  if (newShow && props.batchId) {
    loadData()
  } else {
    batch.value = null
    unmatchedTransfers.value = []
    unsupportedInvestments.value = []
    duplicateCandidates.value = []
    suggestedTransfers.value = []
    accountsList.value = []
  }
})

const balanceMismatch = computed(() => {
  if (sourceTotal.value === null || currentCovelyBalance.value === null) return false
  // Flag if difference is more than 1 cent
  return Math.abs(sourceTotal.value - currentCovelyBalance.value) > 0.01
})

const baseColumns = [
  { title: t('common.date'), key: 'occurred_on', width: 120 },
  { title: t('common.description'), key: 'description' },
  { title: t('common.amount'), key: 'amount', render: (row: any) => Number(row.amount).toFixed(2), width: 120 },
  {
    title: t('common.actions'),
    key: 'actions',
    width: 100,
    render(row: Transaction) {
      return h(
        NButton,
        {
          size: 'small',
          onClick: () => {
            emit('resolve', row)
          }
        },
        { default: () => t('transactions.resolve_btn') || 'Resolve' }
      )
    }
  }
]

const linkingIdx = ref<number | null>(null)
const linkingAll = ref(false)

function getAccountName(accountId: string) {
  const acc = accountsList.value.find(a => a.id === accountId)
  return acc ? acc.name : accountId
}

async function handleLink(pair: { importTxn: Transaction; counterpartTxn: Transaction }, idx: number) {
  linkingIdx.value = idx
  try {
    await txnRepo.linkAsTransfer(pair.importTxn.id, pair.counterpartTxn.id)
    triggerAccountRefresh()
    await loadData()
  } catch (e) {
    console.error('Failed to link transfer', e)
  } finally {
    linkingIdx.value = null
  }
}

async function handleLinkAll() {
  linkingAll.value = true
  try {
    for (const pair of suggestedTransfers.value) {
      await txnRepo.linkAsTransfer(pair.importTxn.id, pair.counterpartTxn.id)
    }
    triggerAccountRefresh()
    await loadData()
  } catch (e) {
    console.error('Failed to link all transfers', e)
  } finally {
    linkingAll.value = false
  }
}
</script>

<template>
  <NModal
    :show="show"
    preset="card"
    :title="$t('transactions.import_review.title') || 'Post-Import Review'"
    style="width: 800px; max-width: 95vw;"
    @update:show="$emit('update:show', $event)"
  >
    <div v-if="loading" style="padding: 24px; text-align: center;">
      Loading review data...
    </div>
    <div v-else-if="batch">
      <!-- Balance Check -->
      <NAlert
        v-if="sourceTotal !== null"
        :type="balanceMismatch ? 'warning' : 'success'"
        :title="balanceMismatch ? 'Balance Mismatch Detected' : 'Balance Matches Source File'"
        style="margin-bottom: 24px"
      >
        <NSpace align="center" justify="space-around" style="margin-top: 12px">
          <NStatistic label="Source File Ledger Balance" :value="sourceTotal.toFixed(2)" />
          <NStatistic label="Current Covely Balance" :value="currentCovelyBalance?.toFixed(2) || '0.00'" />
        </NSpace>
        <div v-if="balanceMismatch" style="margin-top: 12px; font-size: 13px;">
          The source file reported a closing balance that differs from your current Covely account balance. 
          You may have missing transactions or duplicates that were accidentally imported.
        </div>
      </NAlert>

      <NAlert
        v-if="!hasFlags && !balanceMismatch"
        type="success"
        style="margin-bottom: 24px"
      >
        Awesome! We didn't find any unmatched transfers, duplicates, or unsupported investments in this import batch.
      </NAlert>

      <NTabs v-if="hasFlags" type="line" animated>
        <!-- Suggested Transfers -->
        <NTabPane name="suggested" :tab="$t('transactions.import_review.suggested_transfers', { count: suggestedTransfers.length })">
          <div style="margin-bottom: 12px; font-size: 13px; color: #666;">
            {{ $t('transactions.import_review.suggested_transfers_desc') }}
          </div>
          <div v-if="suggestedTransfers.length > 0" class="suggested-list" style="display: flex; flex-direction: column; gap: 12px; max-height: 350px; overflow-y: auto;">
            <div
v-for="(pair, idx) in suggestedTransfers" :key="idx" 
                 style="display: flex; justify-content: space-between; align-items: center; padding: 12px; border-radius: 8px;"
                 :style="{ 
                   backgroundColor: isDark ? '#1e1e1e' : '#fafafc', 
                   border: isDark ? '1px solid #333' : '1px solid #efeff5' 
                 }">
              <div style="flex: 1; display: flex; align-items: center; gap: 16px;">
                <!-- Imported Transaction -->
                <div style="flex: 1;">
                  <div style="font-weight: 600; font-size: 14px;">{{ getAccountName(pair.importTxn.account_id) }}</div>
                  <div style="font-size: 12px; color: #888;">{{ pair.importTxn.occurred_on }}</div>
                  <div style="font-size: 13px; text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">{{ pair.importTxn.description }}</div>
                  <div style="font-weight: bold; font-size: 14px;" :style="{ color: Number(pair.importTxn.amount) >= 0 ? '#18a058' : '#d03050' }">
                    {{ Number(pair.importTxn.amount) >= 0 ? '+' : '' }}{{ Number(pair.importTxn.amount).toFixed(2) }}
                  </div>
                </div>

                <!-- Transfer Arrow -->
                <div style="font-size: 20px; color: #999;">⇄</div>

                <!-- Counterpart Transaction -->
                <div style="flex: 1;">
                  <div style="font-weight: 600; font-size: 14px;">{{ getAccountName(pair.counterpartTxn.account_id) }}</div>
                  <div style="font-size: 12px; color: #888;">{{ pair.counterpartTxn.occurred_on }}</div>
                  <div style="font-size: 13px; text-overflow: ellipsis; overflow: hidden; white-space: nowrap;">{{ pair.counterpartTxn.description }}</div>
                  <div style="font-weight: bold; font-size: 14px;" :style="{ color: Number(pair.counterpartTxn.amount) >= 0 ? '#18a058' : '#d03050' }">
                    {{ Number(pair.counterpartTxn.amount) >= 0 ? '+' : '' }}{{ Number(pair.counterpartTxn.amount).toFixed(2) }}
                  </div>
                </div>
              </div>

              <!-- Action Button -->
              <div style="margin-left: 16px;">
                <NButton type="primary" size="small" :loading="linkingIdx === idx" @click="handleLink(pair, idx)">
                  {{ $t('transactions.import_review.link_as_transfer') }}
                </NButton>
              </div>
            </div>
          </div>
          <div v-else style="padding: 24px; text-align: center; color: #999;">
            {{ $t('transactions.import_review.no_suggested_transfers') }}
          </div>
        </NTabPane>

        <!-- Unmatched Transfers -->
        <NTabPane name="transfers" :tab="`Unmatched Transfers (${unmatchedTransfers.length})`">
          <div style="margin-bottom: 12px; font-size: 13px; color: #666;">
            These transactions were imported as transfers but are not linked to a corresponding transaction in another account. Click "Resolve" to edit the transaction and link it manually.
          </div>
          <NDataTable
            v-if="unmatchedTransfers.length > 0"
            :columns="baseColumns"
            :data="unmatchedTransfers"
            :max-height="300"
            size="small"
            striped
          />
          <div v-else style="padding: 24px; text-align: center; color: #999;">No unmatched transfers</div>
        </NTabPane>

        <!-- Duplicate Candidates -->
        <NTabPane name="duplicates" :tab="`Duplicate Candidates (${duplicateCandidates.length})`">
          <div style="margin-bottom: 12px; font-size: 13px; color: #666;">
            These transactions look suspiciously similar to existing transactions that were ALREADY in your account before this import.
          </div>
          <NDataTable
            v-if="duplicateCandidates.length > 0"
            :columns="baseColumns"
            :data="duplicateCandidates"
            :max-height="300"
            size="small"
            striped
          />
          <div v-else style="padding: 24px; text-align: center; color: #999;">No potential duplicates found</div>
        </NTabPane>

        <!-- Unsupported Investments -->
        <NTabPane name="investments" :tab="`Investments (${unsupportedInvestments.length})`">
          <div style="margin-bottom: 12px; font-size: 13px; color: #666;">
            These transactions were flagged as investment actions (like Buy, Sell, Dividend) by your bank. They were imported as standard Income/Expense. You may want to delete these and log them properly in the Wealth module.
          </div>
          <NDataTable
            v-if="unsupportedInvestments.length > 0"
            :columns="baseColumns"
            :data="unsupportedInvestments"
            :max-height="300"
            size="small"
            striped
          />
          <div v-else style="padding: 24px; text-align: center; color: #999;">No unsupported investments found</div>
        </NTabPane>
      </NTabs>
    </div>

    <template #action>
      <NSpace justify="end">
        <NButton 
          v-if="suggestedTransfers.length > 0" 
          type="primary" 
          :loading="linkingAll" 
          @click="handleLinkAll"
        >
          {{ $t('transactions.import_review.link_all') || 'Link All Transfers' }}
        </NButton>
        <NButton @click="handleClose">Close</NButton>
      </NSpace>
    </template>
  </NModal>
</template>
