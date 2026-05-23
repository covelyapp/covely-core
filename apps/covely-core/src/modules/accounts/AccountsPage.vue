<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { createAccountsRepo } from './accountsRepo'
import type { Account, AccountWithBalance, CreateAccountInput, UpdateAccountInput } from './accountsRepo'
import AccountList from './AccountList.vue'
import AccountForm from './AccountForm.vue'
import AccountDetailPanel from './AccountDetailPanel.vue'
import ImportCsvModal from '@/modules/transactions/ImportCsvModal.vue'
import ImportQifModal from '@/modules/transactions/ImportQifModal.vue'
import ImportOfxModal from '@/modules/transactions/ImportOfxModal.vue'
import ImportHistoryModal from '@/modules/transactions/ImportHistoryModal.vue'
import ImportReviewModal from '@/modules/transactions/ImportReviewModal.vue'
import TransactionForm from '@/modules/transactions/TransactionForm.vue'
import { createTransactionsRepo, type Transaction } from '@/modules/transactions/transactionsRepo'
import { recalculateAccountBalanceHistory, type RecalculateOutput } from '@/services/recalculateAccountBalanceService'
import { NAlert, NText, NSpace, NButton, NModal } from 'naive-ui'
import { useAccountRefresh } from '@/composables/useAccountRefresh'
import { useNavigation } from '@/composables/useNavigation'
import { useFormatting } from '@/services/formattingService'

const { t } = useI18n()
const repo = createAccountsRepo()
const { accountRefreshVersion, triggerAccountRefresh } = useAccountRefresh()
const { navigateToTransactions, triggerAccountForm } = useNavigation()
const { formatCurrency } = useFormatting()

const accounts = ref<AccountWithBalance[]>([])
const showArchived = ref(false)
const editingAccount = ref<Account | null>(null)
const viewingAccountId = ref<string | null>(null)
const error = ref<string | null>(null)
const showAccountFormModal = ref(false)

watch(triggerAccountForm, (val) => {
  if (val) {
    handleNewAccount()
    triggerAccountForm.value = false
  }
}, { immediate: true })

const showImportModal = ref(false)
const showImportQifModal = ref(false)
const showImportOfxModal = ref(false)
const showHistoryModal = ref(false)
const showReviewModal = ref(false)
const reviewBatchId = ref<string | null>(null)
const showTransactionModal = ref(false)
const editingTxn = ref<Transaction | null>(null)
const showAuditModal = ref(false)
const auditResult = ref<RecalculateOutput | null>(null)
const selectedImportAccountId = ref<string | undefined>(undefined)

const txnRepo = createTransactionsRepo()

async function loadAccounts() {
  try {
    accounts.value = await repo.listWithBalances(showArchived.value)
    error.value = null
  } catch (e) {
    error.value = String(e)
  }
}

watch([showArchived, accountRefreshVersion], loadAccounts, { immediate: true })

async function handleSubmit(data: CreateAccountInput | UpdateAccountInput) {
  try {
    if (editingAccount.value) {
      await repo.update(editingAccount.value.id, data as UpdateAccountInput)
      editingAccount.value = null
    } else {
      await repo.create(data as CreateAccountInput)
    }
    showAccountFormModal.value = false
    await loadAccounts()
    triggerAccountRefresh()
    error.value = null
  } catch (e) {
    error.value = String(e)
  }
}

function handleNewAccount() {
  editingAccount.value = null
  showAccountFormModal.value = true
}

function handleEdit(account: Account) {
  editingAccount.value = account
  showAccountFormModal.value = true
}

function handleView(account: Account) {
  viewingAccountId.value = account.id
}

function handleCloseDetail() {
  viewingAccountId.value = null
}

function handleCancelEdit() {
  editingAccount.value = null
  showAccountFormModal.value = false
}

async function handleArchive(account: Account) {
  try {
    await repo.archive(account.id)
    await loadAccounts()
    triggerAccountRefresh()
  } catch (e) {
    error.value = String(e)
  }
}

async function handleUnarchive(account: Account) {
  try {
    await repo.unarchive(account.id)
    await loadAccounts()
    triggerAccountRefresh()
  } catch (e) {
    error.value = String(e)
  }
}

function handleImport(type: 'csv' | 'qif' | 'ofx', account: AccountWithBalance) {
  selectedImportAccountId.value = account.id
  if (type === 'csv') showImportModal.value = true
  else if (type === 'qif') showImportQifModal.value = true
  else if (type === 'ofx') showImportOfxModal.value = true
}

function handleImportSuccess(batchId: string) {
  loadAccounts() // Refresh balances dynamically
  triggerAccountRefresh()
  if (batchId) {
    reviewBatchId.value = batchId
    showReviewModal.value = true
  }
}

function handleReviewBatch(batchId: string) {
  reviewBatchId.value = batchId
  showReviewModal.value = true
}

function handleReviewResolve(txn: Transaction) {
  editingTxn.value = txn
  showTransactionModal.value = true
}

async function handleTransactionSubmit(data: any) {
  try {
    const targetAccountId = data.target_account_id
    if (editingTxn.value) {
      if (data.type === 'transfer' && targetAccountId) {
        await txnRepo.convertToTransfer(editingTxn.value.id, targetAccountId)
      } else {
        await txnRepo.update(editingTxn.value.id, data)
      }
      editingTxn.value = null
    } else {
      if (data.type === 'transfer' && targetAccountId) {
        await txnRepo.transferBetweenAccounts({
          source_account_id: data.account_id,
          destination_account_id: targetAccountId,
          amount: data.amount,
          occurred_on: data.occurred_on,
          description: data.description,
          notes: data.notes,
        })
      } else {
        await txnRepo.create(data)
      }
    }
    showTransactionModal.value = false
    await loadAccounts()
    triggerAccountRefresh()
    // Re-open review modal to see if there's more to do
    if (reviewBatchId.value) {
      showReviewModal.value = true
    }
  } catch (e: any) {
    error.value = e.message || String(e)
  }
}

function handleImportHistoryUndo() {
  loadAccounts()
  triggerAccountRefresh()
}

async function handleAudit(account: AccountWithBalance) {
  try {
    const result = await recalculateAccountBalanceHistory({
      accountId: account.id,
      rebuildSnapshots: false
    })
    auditResult.value = result
    showAuditModal.value = true
  } catch (e: any) {
    const msg = e instanceof Error ? e.message : String(e)
    error.value = t('accounts.audit_failed') + ': ' + msg
  }
}

function handleViewTransactions(account: AccountWithBalance) {
  navigateToTransactions(account.id)
}
</script>

<template>
  <div class="accounts-page">
    <!-- Account Detail overlay -->
    <template v-if="viewingAccountId">
      <AccountDetailPanel
        :account-id="viewingAccountId"
        style="height: 100%; overflow: hidden"
        @close="handleCloseDetail"
      />
    </template>

    <template v-else>
    <div class="page-header">
      <NText tag="h1" style="margin: 0; font-size: 20px; font-weight: 700">{{ $t('accounts.title') }}</NText>
      <NSpace>
        <NButton type="primary" size="small" @click="handleNewAccount">{{ $t('accounts.add_account') }}</NButton>
        <NButton size="small" @click="showHistoryModal = true">{{ $t('accounts.view_import_history') }}</NButton>
      </NSpace>
    </div>

    <NAlert v-if="error" type="error" style="margin: 12px 16px" :show-icon="true" :title="error" />

    <div class="page-content" style="flex: 1; overflow-y: auto;">
      <AccountList
        v-model:show-archived="showArchived"
        :accounts="accounts"
        @edit="handleEdit"
        @view="handleView"
        @archive="handleArchive"
        @unarchive="handleUnarchive"
        @import="handleImport"
        @audit="handleAudit"
        @view-transactions="handleViewTransactions"
      />
    </div>

    <NModal
      v-model:show="showAccountFormModal"
      preset="card"
      style="width: 500px; max-width: 90vw"
      :title="editingAccount ? $t('accounts.edit_account') : $t('accounts.new_account')"
    >
      <AccountForm
        :editing-account="editingAccount"
        @submit="handleSubmit"
        @cancel="handleCancelEdit"
      />
    </NModal>

    <ImportCsvModal
      v-model:show="showImportModal"
      :accounts="accounts"
      :default-account-id="selectedImportAccountId"
      @success="handleImportSuccess"
    />

    <ImportQifModal
      v-model:show="showImportQifModal"
      :accounts="accounts"
      :default-account-id="selectedImportAccountId"
      @success="handleImportSuccess"
    />

    <ImportOfxModal
      v-model:show="showImportOfxModal"
      :accounts="accounts"
      :default-account-id="selectedImportAccountId"
      @success="handleImportSuccess"
    />
    
    <ImportHistoryModal
      v-model:show="showHistoryModal"
      @undo-success="handleImportHistoryUndo"
      @review-batch="handleReviewBatch"
    />

    <NModal
      v-model:show="showAuditModal"
      preset="card"
      :title="$t('accounts.audit_results')"
      style="width: 500px; max-width: 90vw"
    >
      <div v-if="auditResult">
        <div style="margin-bottom: 12px;">{{ $t('accounts.audit_desc') }}</div>
        <div style="display: grid; grid-template-columns: 200px 1fr; gap: 8px;">
          <strong>{{ $t('accounts.txn_count') }}:</strong> <span>{{ auditResult.transactionCount }}</span>
          <strong>{{ $t('accounts.date_range') }}:</strong> <span>{{ auditResult.historyRange.from || 'N/A' }} &mdash; {{ auditResult.historyRange.to || 'N/A' }}</span>
          <strong>{{ $t('accounts.start_balance') }}:</strong> <span>{{ formatCurrency(auditResult.startingBalance) }}</span>
          <strong>{{ $t('accounts.end_balance') }}:</strong> <span style="font-weight: bold; color: #18a058;">{{ formatCurrency(auditResult.endingBalance) }}</span>
        </div>
      </div>
    </NModal>

    <ImportReviewModal
      v-model:show="showReviewModal"
      :batch-id="reviewBatchId"
      @resolve="handleReviewResolve"
    />

    <NModal
      v-model:show="showTransactionModal"
      preset="card"
      :title="$t('transactions.edit_transaction')"
      style="width: 800px; max-width: 95vw"
    >
      <TransactionForm
        :editing-transaction="editingTxn"
        :accounts="accounts"
        @submit="handleTransactionSubmit"
        @cancel="showTransactionModal = false; editingTxn = null"
      />
    </NModal>
    </template><!-- end v-else -->
  </div>
</template>

<style scoped>
.accounts-page {
  display: flex;
  flex-direction: column;
  height: 100vh;
}

.page-header {
  padding: 12px 16px;
  border-bottom: 1px solid #efeff5;
  flex-shrink: 0;
  display: flex;
  justify-content: space-between;
  align-items: center;
}
</style>
