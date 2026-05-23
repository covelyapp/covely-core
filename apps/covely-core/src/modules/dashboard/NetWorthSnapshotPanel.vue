<script setup lang="ts">
import { ref, onMounted, h, computed } from 'vue'
import {
  NButton,
  NDataTable,
  NPopconfirm,
  NSpin,
  NAlert,
  type DataTableColumns,
} from 'naive-ui'
import {
  listNetWorthSnapshots,
  takeNetWorthSnapshot,
  deleteSnapshot,
  type NetWorthSnapshot,
} from '@/services/netWorthSnapshotService'
import { usePreferences } from '@/composables/usePreferences'
import { useFormatting } from '@/services/formattingService'
import { useI18n } from 'vue-i18n'
import Big from 'big.js'

const emit = defineEmits<{
  changed: []
}>()

const { t } = useI18n()
const { isDark } = usePreferences()
const { formatCurrency } = useFormatting()
const snapshots = ref<NetWorthSnapshot[]>([])
const loading = ref(false)
const takingSnapshot = ref(false)
const error = ref<string | null>(null)
const success = ref<string | null>(null)

async function load() {
  loading.value = true
  try {
    snapshots.value = await listNetWorthSnapshots(24)
  } catch (e: any) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}

async function handleTakeSnapshot() {
  takingSnapshot.value = true
  error.value = null
  success.value = null
  try {
    const snap = await takeNetWorthSnapshot()
    success.value = t('dashboard.snapshots.success_saved', { date: snap.snapshot_date })
    await load()
    emit('changed')
  } catch (e: any) {
    error.value = e.message
  } finally {
    takingSnapshot.value = false
  }
}

async function handleDelete(id: string) {
  error.value = null
  success.value = null
  try {
    await deleteSnapshot(id)
    await load()
    emit('changed')
  } catch (e: any) {
    error.value = e.message
  }
}

function fmt(val: string | number) {
  return formatCurrency(val)
}

const columns = computed<DataTableColumns<NetWorthSnapshot>>(() => [
  {
    title: t('dashboard.snapshots.columns.date'),
    key: 'snapshot_date',
    width: 120,
  },
  {
    title: t('dashboard.snapshots.columns.assets'),
    key: 'assets',
    align: 'right',
    render: row => h('span', { style: { color: '#18a058' } }, fmt(row.assets)),
  },
  {
    title: t('dashboard.snapshots.columns.liabilities'),
    key: 'liabilities',
    align: 'right',
    render: row => h('span', { style: { color: '#d03050' } }, fmt(row.liabilities)),
  },
  {
    title: t('dashboard.snapshots.columns.net_worth'),
    key: 'net_worth',
    align: 'right',
    render: row =>
      h('strong', { style: { color: new Big(row.net_worth).gte(0) ? '#18a058' : '#d03050' } }, fmt(row.net_worth)),
  },
  {
    title: '',
    key: 'actions',
    width: 80,
    render: row =>
      h(
        NPopconfirm,
        { onPositiveClick: () => handleDelete(row.id) },
        {
          trigger: () =>
            h(NButton, { size: 'tiny', type: 'error', tertiary: true }, { default: () => t('dashboard.snapshots.delete_btn') }),
          default: () => t('dashboard.snapshots.delete_confirm'),
        }
      ),
  },
])

onMounted(load)
</script>

<template>
  <div class="snapshot-panel" :class="{ 'dark': isDark }">
    <div class="panel-header">
      <span class="panel-title">{{ $t('dashboard.snapshots.title') }}</span>
      <NButton
        type="primary"
        size="small"
        :loading="takingSnapshot"
        @click="handleTakeSnapshot"
      >
        {{ $t('dashboard.snapshots.take_btn') }}
      </NButton>
    </div>

    <NAlert v-if="error" type="error" :title="error" style="margin-bottom: 10px" :show-icon="true" />
    <NAlert v-if="success" type="success" :title="success" style="margin-bottom: 10px" :show-icon="true" />

    <NSpin :show="loading">
      <NDataTable
        v-if="snapshots.length > 0"
        :columns="columns"
        :data="snapshots"
        :bordered="false"
        size="small"
        :max-height="260"
      />
      <div v-else class="empty-msg">{{ $t('dashboard.snapshots.empty') }}</div>
    </NSpin>
  </div>
</template>

<style scoped>
.snapshot-panel {
  background: #ffffff;
  border: 1px solid #e8e8ee;
  border-radius: 12px;
  padding: 20px 24px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.06);
  transition: all 0.2s ease;
}

.snapshot-panel.dark {
  background: #18181c;
  border-color: #2d2d30;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.4);
}

.panel-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
}

.panel-title {
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: #8c8fa8;
}

.empty-msg {
  font-size: 0.82rem;
  color: #9ca3af;
  padding: 16px 0;
  font-style: italic;
}
</style>
