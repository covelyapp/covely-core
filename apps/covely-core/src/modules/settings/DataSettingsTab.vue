<script setup lang="ts">
import { ref, onMounted } from 'vue'
import {
  NSpace,
  NButton,
  NH3,
  NText,
  NCard,
  NGrid,
  NGi,
  NAlert,
  useMessage,
  NPopconfirm,
  NDescriptions,
  NDescriptionsItem,
  NButtonGroup,
  NInputGroup,
  NInput,
  NTooltip
} from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { createAccountsRepo } from '@/modules/accounts/accountsRepo'
import { useDataService } from '@/services/dataService'
import { usePreferences } from '@/composables/usePreferences'
import { open as openDialog } from '@tauri-apps/plugin-dialog'
import { rebuildWeeklySnapshots } from '@/services/historicalNetWorthService'
import { useSubscription } from '@/services/subscriptionService'

const { t } = useI18n()
const dataService = useDataService()
const message = useMessage()
const { lastBackupDate, autoBackupPath, setPreference } = usePreferences()
const { } = useSubscription()

const loading = ref(false)
const hasAccounts = ref(false)

onMounted(async () => {
  const repo = createAccountsRepo()
  const accounts = await repo.list(false)
  hasAccounts.value = accounts.length > 0
})

async function handleSelectFolder() {
  try {
    const selected = await openDialog({
      directory: true,
      multiple: false,
      title: t('settings.backup_folder')
    })

    if (selected) {
      await setPreference('auto_backup_path', selected as string)
      message.success(t('settings.pref_updated'))
    }
  } catch (e: any) {
    message.error(`${t('settings.pref_failed')}: ${e.message}`)
  }
}

async function handleManualBackup() {
  loading.value = true
  try {
    const success = await dataService.createManualBackup()
    if (success) {
      message.success(t('settings.backup_success'))
      await setPreference('last_backup_date', new Date().toISOString())
    }
  } catch (e: any) {
    message.error(`${t('settings.backup_failed')}: ${e.message}`)
  } finally {
    loading.value = false
  }
}

async function handleRestore() {
  try {
    await dataService.restoreFromBackup()
    // Service handles reload on success
  } catch (e: any) {
    message.error(`${t('settings.restore_failed')}: ${e.message}`)
  }
}


async function handleReset() {
  loading.value = true
  try {
    await dataService.resetAllData()
    message.success(t('settings.reset_success'))
    window.location.reload()
  } catch (e: any) {
    message.error(`${t('settings.pref_failed')}: ${e.message}`)
  } finally {
    loading.value = false
  }
}

async function handleSeedDemo() {
  loading.value = true
  try {
    await dataService.seedDemoData()
    message.success(t('settings.demo_success'))
    window.location.reload()
  } catch (e: any) {
    message.error(`${t('settings.pref_failed')}: ${e.message}`)
  } finally {
    loading.value = false
  }
}

async function handleRebuildHistory() {
  loading.value = true
  try {
    await rebuildWeeklySnapshots(6)
    message.success(t('settings.history_success'))
  } catch (e: any) {
    message.error(`${t('settings.pref_failed')}: ${e.message}`)
  } finally {
    loading.value = false
  }
}

async function handleExportZip() {
  loading.value = true
  try {
    const saved = await dataService.exportToZip()
    if (saved) message.success(t('settings.export_data_success'))
  } catch (e: any) {
    message.error(`${t('settings.export_data_failed')}: ${e.message}`)
  } finally {
    loading.value = false
  }
}

function formatDate(iso: string | null) {
  if (!iso) return t('settings.never')
  return new Date(iso).toLocaleString()
}
</script>

<template>
  <div class="data-settings">
    <NSpace vertical size="large">
      <div class="header">
        <NH3 style="margin: 0">{{ $t('settings.data_management') }}</NH3>
        <NText depth="3">{{ $t('settings.data_desc') }}</NText>
      </div>

      <NAlert type="info" :title="$t('settings.privacy_note_title')">
        {{ $t('settings.privacy_note_desc') }}
      </NAlert>

      <NGrid :cols="2" x-gap="16" y-gap="16">
        <NGi>
          <NCard :title="$t('settings.db_backup')" size="small">
            <NSpace vertical>
              <NDescriptions :column="1" size="small" label-placement="left">
                <NDescriptionsItem :label="$t('settings.last_backup')">
                  <NText type="info" strong>{{ formatDate(lastBackupDate) }}</NText>
                </NDescriptionsItem>
              </NDescriptions>

              <NSpace vertical :size="4">
                <NText depth="3" style="font-size: 0.85rem">{{ $t('settings.backup_folder') }}:</NText>
                <NInputGroup>
                  <NInput :value="autoBackupPath" :placeholder="$t('settings.no_folder')" readonly size="small" />
                  <NButton size="small" @click="handleSelectFolder">{{ $t('settings.select') }}</NButton>
                </NInputGroup>
              </NSpace>

              <NText depth="3" style="font-size: 0.85rem">
                {{ $t('settings.db_backup_desc') }}
              </NText>

              <NButtonGroup style="width: 100%">
                <NButton type="primary" secondary style="flex: 1" :loading="loading" @click="handleManualBackup">
                  {{ $t('settings.create_backup_btn') }}
                </NButton>
                <NButton type="warning" ghost @click="handleRestore">
                  {{ $t('settings.restore_btn') }}
                </NButton>
              </NButtonGroup>
            </NSpace>
          </NCard>
        </NGi>

        <NGi>
          <NCard :title="$t('settings.history_maint')" size="small">
            <NSpace vertical>
              <NText depth="3" style="font-size: 0.85rem">
                {{ $t('settings.rebuild_history_desc') }}
              </NText>
              <NButton block type="primary" secondary :loading="loading" @click="handleRebuildHistory">
                {{ $t('settings.rebuild_history_btn') }}
              </NButton>
            </NSpace>
          </NCard>
        </NGi>

        <NGi>
          <NCard :title="$t('settings.export_data')" size="small">
            <NSpace vertical>
              <NText depth="3" style="font-size: 0.85rem">
                {{ $t('settings.export_data_desc') }}
              </NText>
              <NButton block type="primary" secondary :loading="loading" @click="handleExportZip">
                ⬇️ {{ $t('settings.export_data_btn') }}
              </NButton>
            </NSpace>
          </NCard>
        </NGi>

        <NGi :span="2">
          <NCard :title="$t('settings.maintenance')" size="small" class="danger-card">
            <NSpace vertical>
              <NText depth="3" style="font-size: 0.85rem">
                {{ $t('settings.destructive_ops') }}
              </NText>
              <NSpace>
                <NPopconfirm @positive-click="handleReset">
                  <template #trigger>
                    <NButton type="error" ghost>{{ $t('settings.reset_all_btn') }}</NButton>
                  </template>
                  {{ $t('settings.reset_confirm') }}
                </NPopconfirm>

                <NPopconfirm v-if="!hasAccounts" @positive-click="handleSeedDemo">
                  <template #trigger>
                    <NButton type="default" tertiary>{{ $t('settings.load_demo_btn') }}</NButton>
                  </template>
                  {{ $t('settings.demo_confirm') }}
                </NPopconfirm>

                <NTooltip v-else placement="top">
                  <template #trigger>
                    <div style="display:inline-block">
                      <NButton type="default" tertiary disabled>{{ $t('settings.load_demo_btn') }}</NButton>
                    </div>
                  </template>
                  {{ $t('settings.demo_empty_only') }}
                </NTooltip>
              </NSpace>
            </NSpace>
          </NCard>
        </NGi>
      </NGrid>
    </NSpace>
  </div>
</template>

<style scoped>
.data-settings {
  max-width: 800px;
}

.header {
  margin-bottom: 8px;
}

.danger-card {
  border: 1px dashed #ffccc7;
}
</style>
