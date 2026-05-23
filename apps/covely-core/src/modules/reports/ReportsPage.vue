<script setup lang="ts">
import { ref, watch } from 'vue'
import { NTabs, NTabPane } from 'naive-ui'
import { BarChartOutline, WaterOutline, CalendarOutline, TrendingUpOutline, StorefrontOutline } from '@vicons/ionicons5'
import SpendingAnalysisTab from './SpendingAnalysisTab.vue'
import CashFlowPage from './CashFlowPage.vue'
import SpendHeatmapTab from './SpendHeatmapTab.vue'
import CashFlowForecastTab from './CashFlowForecastTab.vue'
import TopMerchantsTab from './TopMerchantsTab.vue'
import ProReportGate from './ProReportGate.vue'
import { useSubscription } from '@/services/subscriptionService'
import { useNavigation } from '@/composables/useNavigation'

const { isPro } = useSubscription()
const { reportsTab } = useNavigation()
const activeTab = ref(reportsTab.value)

// Sync internal tab if global state changes
watch(reportsTab, (newVal) => {
  activeTab.value = newVal
})

// Sync global state if user clicks directly on a tab in this page
watch(activeTab, (newVal) => {
  reportsTab.value = newVal
})
</script>

<template>
  <div class="reports-container">
    <NTabs
      v-model:value="activeTab"
      type="line"
      animated
      class="reports-tabs"
      content-style="height: 100%;"
    >
      <NTabPane name="spending" :tab="$t('reports.tabs.spending')">
        <template #tab>
          <div class="tab-label">
            <BarChartOutline style="width: 16px; margin-right: 6px" />
            {{ $t('reports.tabs.spending') }}
          </div>
        </template>
        <SpendingAnalysisTab />
      </NTabPane>

      <NTabPane name="cashflow" :tab="$t('reports.tabs.cashflow')">
        <template #tab>
          <div class="tab-label">
            <WaterOutline style="width: 16px; margin-right: 6px" />
            {{ $t('reports.tabs.cashflow') }}
          </div>
        </template>
        <CashFlowPage />
      </NTabPane>

      <NTabPane name="heatmap" :tab="$t('reports.tabs.heatmap')">
        <template #tab>
          <div class="tab-label">
            <CalendarOutline style="width: 16px; margin-right: 6px" />
            {{ $t('reports.tabs.heatmap') }}
            <span v-if="!isPro" class="pro-badge">PRO</span>
          </div>
        </template>

        <!-- Pro gate: shows blur + upgrade prompt if not Pro -->
        <ProReportGate
          v-if="!isPro"
          :title="$t('reports.pro_gate.heatmap_title')"
          :description="$t('reports.pro_gate.heatmap_desc')"
        >
          <!-- Blurred preview underneath -->
          <SpendHeatmapTab />
        </ProReportGate>
        <SpendHeatmapTab v-else />
      </NTabPane>

      <NTabPane name="forecast" :tab="$t('reports.tabs.forecast')">
        <template #tab>
          <div class="tab-label">
            <TrendingUpOutline style="width: 16px; margin-right: 6px" />
            {{ $t('reports.tabs.forecast') }}
            <span v-if="!isPro" class="pro-badge">PRO</span>
          </div>
        </template>
        <ProReportGate
          v-if="!isPro"
          :title="$t('reports.pro_gate.forecast_title')"
          :description="$t('reports.pro_gate.forecast_desc')"
        >
          <CashFlowForecastTab />
        </ProReportGate>
        <CashFlowForecastTab v-else />
      </NTabPane>

      <NTabPane name="merchants" :tab="$t('reports.tabs.merchants')">
        <template #tab>
          <div class="tab-label">
            <StorefrontOutline style="width: 16px; margin-right: 6px" />
            {{ $t('reports.tabs.merchants') }}
            <span v-if="!isPro" class="pro-badge">PRO</span>
          </div>
        </template>
        <ProReportGate
          v-if="!isPro"
          :title="$t('reports.pro_gate.merchants_title')"
          :description="$t('reports.pro_gate.merchants_desc')"
        >
          <TopMerchantsTab />
        </ProReportGate>
        <TopMerchantsTab v-else />
      </NTabPane>
    </NTabs>
  </div>
</template>

<style scoped>
.reports-container {
  height: 100%;
  display: flex;
  flex-direction: column;
}

:deep(.reports-tabs) {
  height: 100%;
}

:deep(.reports-tabs .n-tabs-nav) {
  padding: 0 24px;
}

:global(.dark) :deep(.reports-tabs .n-tabs-nav) {
  background: #18181c;
  border-bottom: 1px solid #2d2d30;
}

:deep(.reports-tabs .n-tab-pane) {
  padding: 0;
  height: 100%;
}

.tab-label {
  display: flex;
  align-items: center;
  font-weight: 600;
  font-size: 0.9rem;
  gap: 4px;
  transition: color 0.3s ease;
}

:global(.dark) .tab-label {
  color: #a8a8b3;
}

.pro-badge {
  display: inline-flex;
  align-items: center;
  background: linear-gradient(135deg, #6366f1, #a855f7);
  color: #fff;
  font-size: 0.6rem;
  font-weight: 800;
  letter-spacing: 0.05em;
  padding: 1px 5px;
  border-radius: 4px;
  margin-left: 4px;
  vertical-align: middle;
}
</style>

