<script setup lang="ts">
import { ref, watch } from 'vue'
import { NTabs, NTabPane, NH2 } from 'naive-ui'
import { useNavigation } from '@/composables/useNavigation'
import CategoriesSettingsTab from '@/modules/categories/CategoriesSettingsTab.vue'
import AutomationRulesTab from '@/modules/automation/AutomationRulesTab.vue'
import PreferencesTab from './PreferencesTab.vue'
import DataSettingsTab from './DataSettingsTab.vue'
import SubscriptionTab from './SubscriptionTab.vue'
import CurrencySettingsTab from './CurrencySettingsTab.vue'

const { settingsTab } = useNavigation()
const activeTab = ref(settingsTab.value)

// Sync internal tab if global state changes (e.g. via deep link)
watch(settingsTab, (newVal) => {
  activeTab.value = newVal
})

// Sync global state if user clicks directly on a tab in this page
watch(activeTab, (newVal) => {
  settingsTab.value = newVal
})
</script>

<template>
  <div class="settings-page">
    <div class="page-header">
      <NH2 style="margin: 0">{{ $t('nav.settings') }}</NH2>
    </div>

    <div class="settings-content">
      <NTabs
        v-model:value="activeTab"
        type="line"
        placement="left"
        animated
        style="height: 100%"
        pane-style="padding-left: 24px; padding-right: 24px; padding-bottom: 24px; overflow-y: auto;"
      >
        <NTabPane name="preferences" :tab="$t('settings.tabs.preferences')">
          <PreferencesTab />
        </NTabPane>
        <NTabPane name="subscription" :tab="$t('settings.tabs.subscription')">
          <SubscriptionTab />
        </NTabPane>
        <NTabPane name="currency" :tab="$t('settings.tabs.currency')">
          <CurrencySettingsTab />
        </NTabPane>
        <NTabPane name="categories" :tab="$t('settings.tabs.categories')">
          <CategoriesSettingsTab />
        </NTabPane>
        <NTabPane name="automation" :tab="$t('settings.tabs.automation')">
          <AutomationRulesTab />
        </NTabPane>
        <NTabPane name="data" :tab="$t('settings.tabs.data')">
          <DataSettingsTab />
        </NTabPane>
        <!-- Future settings tabs go here -->
      </NTabs>
    </div>
  </div>
</template>

<style scoped>
.settings-page {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.page-header {
  padding: 16px 24px;
  border-bottom: 1px solid #efeff5;
  flex-shrink: 0;
}

.settings-content {
  flex: 1;
  overflow: hidden;
  padding: 16px 0;
}

:deep(.n-tabs-nav) {
  width: 200px;
}
</style>
