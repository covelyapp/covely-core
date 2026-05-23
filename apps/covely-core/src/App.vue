<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import {
  NLayout,
  NLayoutContent,
  NLayoutSider,
  NConfigProvider,
  NGlobalStyle,
  NMessageProvider,
  NDialogProvider,
  NNotificationProvider,
  NButton,
  NText,
  NSpin
} from 'naive-ui'

import DashboardPage from '@/modules/dashboard/DashboardPage.vue'
import AccountsPage from '@/modules/accounts/AccountsPage.vue'
import TransactionsPage from '@/modules/transactions/TransactionsPage.vue'
import ReportsPage from '@/modules/reports/ReportsPage.vue'
import SettingsPage from '@/modules/settings/SettingsPage.vue'
import BudgetPage from '@/modules/budgets/BudgetPage.vue'
import WealthPage from '@/modules/wealth/WealthPage.vue'
import HelpPage from '@/modules/help/HelpPage.vue'
import OnboardingWizard from '@/modules/onboarding/OnboardingWizard.vue'
import RecurringPage from '@/modules/recurring/RecurringPage.vue'
import AppSidebar from '@/modules/layout/AppSidebar.vue'
import ClassicSidebar from '@/modules/layout/ClassicSidebar.vue'
import AppHeader from '@/modules/layout/AppHeader.vue'
import AuthLockScreen from '@/modules/auth/AuthLockScreen.vue'
import GlobalSearch from '@/components/GlobalSearch.vue'

import { useNavigation } from '@/composables/useNavigation'
import { initPreferences, usePreferences } from '@/composables/usePreferences'
import { useAuth } from '@/modules/auth/useAuth'

import { useAppTheme } from '@/composables/useAppTheme'
import { useAppStartup } from '@/composables/useAppStartup'

initPreferences()

const { isDark, menuStyle, resolvedTheme, preferences } = usePreferences()
const { activeTab, setActiveTab, triggerCsvImport, triggerAccountForm, triggerTransactionForm, triggerGlobalSearch } = useNavigation()
const { isLocked } = useAuth()

const { currentThemeOverrides } = useAppTheme(isDark, menuStyle)
const { isAppReady, appError, hasAccounts } = useAppStartup()

const showGlobalSearch = ref(false)

watch(triggerGlobalSearch, (val) => {
  if (val) {
    showGlobalSearch.value = true
    triggerGlobalSearch.value = false
  }
})

const showOnboarding = computed(() => !isLocked.value && preferences.value.onboarding_completed !== 'true' && !hasAccounts.value)

function handleNewAccount() {
  setActiveTab('accounts')
  triggerAccountForm.value = true
}

function handleNewTransaction() {
  setActiveTab('transactions')
  triggerTransactionForm.value = true
}

function handleNewImport() {
  setActiveTab('transactions')
  triggerCsvImport.value = true
}

function handleRetry() {
  window.location.reload()
}
</script>

<template>
  <NConfigProvider :theme="resolvedTheme" :theme-overrides="currentThemeOverrides">
    <NGlobalStyle />
    <NMessageProvider>
      <NDialogProvider>
        <NNotificationProvider>
          <NLayout has-sider class="app-layout" :class="{ 'dark': isDark }">
            <AppSidebar v-if="menuStyle !== 'classic'" />
            <NLayoutSider
              v-else
              :width="240"
              :collapsed="false"
              bordered
              class="classic-sidebar-wrapper"
            >
              <ClassicSidebar />
            </NLayoutSider>

            <NLayout>
              <AppHeader 
                @new-account="handleNewAccount" 
                @new-transaction="handleNewTransaction"
                @new-import="handleNewImport" 
                @open-search="showGlobalSearch = true"
              />

              <NLayoutContent content-style="padding: 0;" :style="{ background: isDark ? '#101014' : '#f8f9fa' }">
                <main v-if="isAppReady" class="page-container">
                  <DashboardPage v-if="activeTab === 'dashboard'" />
                  <AccountsPage v-if="activeTab === 'accounts'" />
                  <TransactionsPage v-if="activeTab === 'transactions'" />
                  <ReportsPage v-if="activeTab === 'reports'" />
                  <BudgetPage v-if="activeTab === 'budget'" />
                  <WealthPage v-if="activeTab === 'wealth'" />
                  <RecurringPage v-if="activeTab === 'recurring'" />
                  <SettingsPage v-if="activeTab === 'settings'" />
                  <HelpPage v-if="activeTab === 'help'" />
                </main>
                <div v-else class="app-loading">
                  <div v-if="appError" class="error-container">
                    <NText type="error" strong style="font-size: 18px; display: block; margin-bottom: 12px;">
                      Database Initialization Failed
                    </NText>
                    <NText depth="3" style="display: block; margin-bottom: 24px; max-width: 400px; text-align: center;">
                      {{ appError }}
                    </NText>
                    <NButton type="primary" @click="handleRetry">
                      Retry Launch
                    </NButton>
                  </div>
                  <NSpin v-else size="large" />
                </div>
              </NLayoutContent>
            </NLayout>

            <OnboardingWizard v-model:show="showOnboarding" />

            <!-- Global Search Modal -->
            <GlobalSearch v-model:show="showGlobalSearch" />

            <!-- Authentication Overlay -->
            <AuthLockScreen />
          </NLayout>
        </NNotificationProvider>
      </NDialogProvider>
    </NMessageProvider>
  </NConfigProvider>
</template>

<style>
* {
  box-sizing: border-box;
}

html,
body,
#app {
  margin: 0;
  padding: 0;
  height: 100%;
  font-family: Inter, system-ui, -apple-system, sans-serif;
}

/* Global Dark Mode Overrides */
body.dark {
  background-color: #101014;
  color: #efeff5;
}

body.dark .section-title,
body.dark .panel-title {
  color: #ffffff !important;
}

body.dark .n-card,
body.dark .panel,
body.dark .stat-card,
body.dark .n-tabs-nav,
body.dark .reports-page,
body.dark .cat-table,
body.dark .kpi,
body.dark .page-header,
body.dark .chart-card,
body.dark .table-card,
body.dark .cash-flow-page,
body.dark .top-merchants-page,
body.dark .merchants-table,
body.dark .breakdown-column,
body.dark .column-header,
body.dark .top-table {
  background-color: #18181c !important;
  border-color: #2d2d30 !important;
}

body.dark .page-title,
body.dark .account-name,
body.dark .stat-value,
body.dark .panel-title,
body.dark .kpi-value,
body.dark .cat-name,
body.dark .tab-label,
body.dark .merchants-table tbody td,
body.dark .prev-spend,
body.dark .top-table tbody td,
body.dark .table-title,
body.dark .rank {
  color: #ffffff !important;
}

body.dark .reports-page,
body.dark .cash-flow-page,
body.dark .heatmap-page,
body.dark .top-merchants-page {
  background-color: #101014 !important;
}

body.dark .compact-table thead th,
body.dark .compact-table tbody td,
body.dark table thead th,
body.dark table tbody tr {
  border-bottom-color: #2d2d30 !important;
}

body.dark .clickable-row:hover,
body.dark tr:hover {
  background-color: #252529 !important;
}
</style>

<style scoped>
.app-layout {
  height: 100vh;
}

.page-container {
  height: 100%;
  overflow-y: auto;
}

.app-loading {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  flex-direction: column;
}

.error-container {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 32px;
  background: rgba(208, 48, 80, 0.05);
  border-radius: 12px;
  border: 1px solid rgba(208, 48, 80, 0.2);
}
</style>