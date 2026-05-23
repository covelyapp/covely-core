<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useNavigation } from '@/composables/useNavigation'
import { usePreferences } from '@/composables/usePreferences'
import { useAuth } from '@/modules/auth/useAuth'
import { useSubscription } from '@/services/subscriptionService'
import {
  WalletOutline,
  TrendingUpOutline,
  ReaderOutline,
  PieChartOutline,
  CalendarOutline,
  SearchOutline,
  DocumentTextOutline,
  HomeOutline,
  LockClosedOutline,
  HelpCircleOutline
} from '@vicons/ionicons5'

const { activeTab, setActiveTab, sidebarContext, triggerAccountForm, triggerTransactionForm, triggerCsvImport, triggerTransferForm, triggerAssetForm, triggerPriceSync, triggerWealthSetup, triggerGlobalSearch } = useNavigation()
const { isDark } = usePreferences()
const { lock } = useAuth()
const { isPro } = useSubscription()
const { t } = useI18n()

// Helper to trigger global search modal
function handleGlobalSearch() {
  triggerGlobalSearch.value = true
}

// Helper to trigger add asset modal
function handleAddAsset() {
  setActiveTab('wealth', 'securities')
  triggerAssetForm.value = true
}

// Helper to trigger price sync action
function handleSyncPrice() {
  setActiveTab('wealth', 'securities')
  triggerPriceSync.value = true
}

// Helper to trigger record trade modal
function handleRecordTrade() {
  setActiveTab('wealth', 'portfolio')
  triggerWealthSetup.value = true
}

// Helper to trigger account form
function handleAddAccount() {
  setActiveTab('accounts')
  triggerAccountForm.value = true
}

// Helper to trigger transaction form (expense default)
function handleAddTransaction() {
  setActiveTab('transactions')
  triggerTransactionForm.value = true
}

// Helper to trigger CSV import
function handleImportData() {
  setActiveTab('transactions')
  triggerCsvImport.value = true
}

// Helper to trigger transfer fund modal
function handleTransferFund() {
  setActiveTab('transactions')
  triggerTransferForm.value = true
}



</script>

<template>
  <div class="classic-sidebar" :class="{ 'dark': isDark }">
    <!-- Retro Header Logo -->
    <div class="logo-area" @click="setActiveTab('dashboard')">
      <div class="ms-brand">COVELY®</div>
      <div class="money-brand">Classic</div>
      <div class="divider-dot"></div>
    </div>

    <!-- Main Navigation Content -->
    <div class="sidebar-scrollable">

      <!-- DASHBOARD / MAIN CLASSIC MENU -->
      <div v-if="sidebarContext === 'dashboard'" class="menu-section">

        <!-- Quick Actions Group -->
        <div class="nav-group">
          <div class="nav-links">
            <a class="nav-link highlight" @click="handleAddTransaction">{{ t('classic_sidebar.add_transaction') }}</a>
            <a class="nav-link highlight" @click="handleAddAccount">{{ t('classic_sidebar.add_account') }}</a>
            <a class="nav-link highlight" @click="handleGlobalSearch">{{ t('classic_sidebar.global_search') }}</a>
          </div>
        </div>

        <div class="group-divider"></div>

        <!-- Account List Group -->
        <div class="nav-group">
          <h3 class="group-title">{{ t('classic_sidebar.my_accounts') }}</h3>
          <div class="nav-links">
            <a class="nav-link" @click="setActiveTab('transactions')">{{ t('classic_sidebar.transactions_ledger') }}</a>
            <a class="nav-link" @click="setActiveTab('reports', 'cashflow')">{{ t('classic_sidebar.cash_flow_analysis') }}</a>
            <div class="more-link" @click="setActiveTab('accounts')">{{ t('classic_sidebar.more') }} <span class="caret">▸</span></div>
          </div>
        </div>

        <div class="group-divider"></div>

        <!-- Bills Summary Group -->
        <div class="nav-group">
          <h3 class="group-title">{{ t('classic_sidebar.recurring_bills') }}</h3>
          <div class="nav-links">
            <a class="nav-link" @click="setActiveTab('recurring')">{{ t('classic_sidebar.bills_and_payments') }}</a>
          </div>
        </div>

        <div class="group-divider"></div>

        <!-- Budget Summary Group -->
        <div class="nav-group">
          <h3 class="group-title">{{ t('classic_sidebar.active_budgets') }}</h3>
          <div class="nav-links">
            <a class="nav-link" @click="setActiveTab('budget')">{{ t('classic_sidebar.budget_planner') }}</a>
          </div>
        </div>

        <div class="group-divider"></div>

        <!-- Reports Group -->
        <div class="nav-group">
          <h3 class="group-title">{{ t('classic_sidebar.financial_reports') }}</h3>
          <div class="nav-links">
            <a class="nav-link" @click="setActiveTab('reports', 'spending')">{{ t('classic_sidebar.income_vs_expense') }}</a>
            <a
class="nav-link" :class="{ 'disabled': !isPro }"
              @click="isPro ? setActiveTab('reports', 'forecast') : null">
              {{ t('classic_sidebar.cash_flow_forecast') }} <span v-if="!isPro" class="pro-lock-badge">PRO</span>
            </a>
            <a
class="nav-link" :class="{ 'disabled': !isPro }"
              @click="isPro ? setActiveTab('reports', 'heatmap') : null">
              {{ t('classic_sidebar.spend_heatmap') }} <span v-if="!isPro" class="pro-lock-badge">PRO</span>
            </a>
          </div>
        </div>

        <div class="group-divider"></div>

        <!-- Investing Group -->
        <div class="nav-group">
          <h3 class="group-title">{{ t('classic_sidebar.wealth_portfolios') }}</h3>
          <div class="nav-links">
            <a class="nav-link" @click="setActiveTab('wealth', 'portfolio')">{{ t('classic_sidebar.portfolio_tracker') }}</a>
            <a class="nav-link" @click="setActiveTab('wealth', 'securities')">{{ t('classic_sidebar.securities') }}</a>
          </div>
        </div>

        <div class="group-divider"></div>

        <!-- Settings Group -->
        <div class="nav-group">
          <h3 class="group-title">{{ t('classic_sidebar.settings') }}</h3>
          <div class="nav-links">
            <a class="nav-link" @click="setActiveTab('settings', 'preferences')">{{ t('classic_sidebar.preferences') }}</a>
            <a class="nav-link" @click="setActiveTab('settings', 'categories')">{{ t('classic_sidebar.categories') }}</a>
            <a class="nav-link" @click="setActiveTab('settings', 'automation')">{{ t('classic_sidebar.automation_rules') }}</a>
            <a class="nav-link" @click="setActiveTab('settings', 'subscription')">{{ t('classic_sidebar.subscription') }}</a>
          </div>
        </div>

        <!-- Planning Group (Under Development)
        <div class="group-divider"></div>

        <div class="nav-group">
          <h3 class="group-title">Goal Planning</h3>
          <div class="nav-links">
            <a class="nav-link" @click="setActiveTab('wealth')">Debt Reducer</a>
            <a class="nav-link" @click="setActiveTab('wealth')">Future Estimator</a>
            <div class="more-link">More <span class="caret">▸</span></div>
          </div>
        </div>
        -->

        <!-- Taxes Group (Under Development)
        <div class="group-divider"></div>

        <div class="nav-group">
          <h3 class="group-title">Tax Summaries</h3>
          <div class="nav-links">
            <a class="nav-link" @click="setActiveTab('reports')">Tax Calculator</a>
            <a class="nav-link" @click="setActiveTab('reports')">Business Tax Sheet</a>
            <a class="nav-link" @click="setActiveTab('reports')">Tax Write-offs</a>
            <div class="more-link">More <span class="caret">▸</span></div>
          </div>
        </div>
        -->

      </div>

      <!-- BANKING TASKS SIDEBAR (ACCOUNTS / TRANSACTIONS) -->
      <div v-else-if="sidebarContext === 'banking'" class="menu-section">
        <div class="section-badge">{{ t('classic_sidebar.banking_badge') }}</div>

        <!-- Common Tasks -->
        <div class="nav-group">
          <h3 class="group-title underlined">{{ t('classic_sidebar.frequent_actions') }}</h3>
          <div class="nav-links">
            <a class="nav-link task" @click="handleAddAccount">{{ t('classic_sidebar.create_new_account') }}</a>
            <a class="nav-link task" @click="handleImportData">{{ t('classic_sidebar.import_data') }}</a>
            <a class="nav-link task" @click="handleTransferFund">{{ t('classic_sidebar.transfer_fund') }}</a>
            <a class="nav-link task" @click="setActiveTab('settings', 'categories')">{{ t('classic_sidebar.configure_categories') }}</a>
          </div>
        </div>


        <div class="group-divider"></div>

        <!-- Related Links -->
        <div class="nav-group">
          <h3 class="group-title underlined">{{ t('classic_sidebar.useful_resources') }}</h3>
          <div class="nav-links">
            <a class="nav-link task" @click="setActiveTab('settings', 'automation')">{{ t('classic_sidebar.automation_rules') }}</a>
            <a class="nav-link task" @click="setActiveTab('settings', 'currency')">{{ t('classic_sidebar.currency_rates') }}</a>
            <a class="nav-link task" @click="setActiveTab('settings', 'data')">{{ t('classic_sidebar.export_data') }}</a>
          </div>
        </div>
      </div>

      <!-- BUDGET TASKS SIDEBAR -->
      <div v-else-if="sidebarContext === 'budget'" class="menu-section">
        <div class="section-badge">{{ t('classic_sidebar.budgeting_badge') }}</div>

        <!-- Common Tasks -->
        <div class="nav-group">
          <h3 class="group-title underlined">{{ t('classic_sidebar.frequent_actions') }}</h3>
          <div class="nav-links">
            <a class="nav-link task" @click="setActiveTab('reports', 'spending')">{{ t('classic_sidebar.analyze_expenses') }}</a>
            <a class="nav-link task" @click="setActiveTab('settings', 'categories')">{{ t('classic_sidebar.assign_categories') }}</a>
          </div>
        </div>
      </div>

      <!-- WEALTH / PORTFOLIO / PLANNING SIDEBAR -->
      <div v-else-if="sidebarContext === 'wealth'" class="menu-section">
        <div class="section-badge">{{ t('classic_sidebar.investing_badge') }}</div>

        <!-- Wealth Tracking Tools -->
        <div class="nav-group">
          <h3 class="group-title underlined">{{ t('classic_sidebar.wealth_tracking_tools') }}</h3>
          <div class="nav-links">
            <a class="nav-link tool" @click="handleAddAsset">
              <span class="tool-icon">
                <WalletOutline />
              </span> {{ t('classic_sidebar.add_new_asset') }}
            </a>
            <a class="nav-link tool" @click="handleSyncPrice">
              <span class="tool-icon">
                <TrendingUpOutline />
              </span> {{ t('classic_sidebar.sync_price') }}
            </a>
            <a class="nav-link tool" @click="handleRecordTrade">
              <span class="tool-icon">
                <ReaderOutline />
              </span> {{ t('classic_sidebar.record_trade') }}
            </a>
          </div>
        </div>
      </div>

      <!-- REPORTS / TAX TOOLS SIDEBAR -->
      <div v-else-if="sidebarContext === 'reports'" class="menu-section">
        <div class="section-badge">{{ t('classic_sidebar.reports_badge') }}</div>

        <!-- Available Reports -->
        <div class="nav-group">
          <h3 class="group-title underlined">{{ t('classic_sidebar.report_sheets') }}</h3>
          <div class="nav-links">
            <a class="nav-link tool" @click="setActiveTab('reports', 'spending')">
              <span class="tool-icon">
                <DocumentTextOutline />
              </span> {{ t('classic_sidebar.income_vs_expense') }}
            </a>
            <a class="nav-link tool" @click="setActiveTab('reports', 'cashflow')">
              <span class="tool-icon">
                <TrendingUpOutline />
              </span> {{ t('classic_sidebar.cash_flow_analysis') }}
            </a>
            <a
class="nav-link tool" :class="{ 'disabled': !isPro }"
              @click="isPro ? setActiveTab('reports', 'heatmap') : null">
              <span class="tool-icon">
                <PieChartOutline />
              </span> {{ t('classic_sidebar.spend_heatmap') }} <span v-if="!isPro" class="pro-lock-badge">PRO</span>
            </a>
            <a
class="nav-link tool" :class="{ 'disabled': !isPro }"
              @click="isPro ? setActiveTab('reports', 'forecast') : null">
              <span class="tool-icon">
                <CalendarOutline />
              </span> {{ t('classic_sidebar.cash_flow_forecast') }} <span v-if="!isPro" class="pro-lock-badge">PRO</span>
            </a>
            <a
class="nav-link tool" :class="{ 'disabled': !isPro }"
              @click="isPro ? setActiveTab('reports', 'merchants') : null">
              <span class="tool-icon">
                <SearchOutline />
              </span> {{ t('classic_sidebar.merchant_analysis') }} <span v-if="!isPro" class="pro-lock-badge">PRO</span>
            </a>
          </div>
        </div>
      </div>

      <!-- RECURRING TASKS SIDEBAR -->
      <div v-else-if="sidebarContext === 'recurring'" class="menu-section">
        <div class="section-badge">{{ t('classic_sidebar.recurring_badge') }}</div>
      </div>

      <!-- GENERAL DEFAULT OR HELP/SETTINGS SIDEBAR -->
      <div v-else class="menu-section">
        <div class="section-badge">{{ activeTab.toUpperCase() }}</div>

        <div class="nav-group">
          <h3 class="group-title underlined">{{ t('classic_sidebar.settings_support') }}</h3>
          <div class="nav-links">
            <a class="nav-link task" @click="setActiveTab('settings', 'preferences')">{{ t('classic_sidebar.user_preferences') }}</a>
            <a class="nav-link task" @click="setActiveTab('settings', 'currency')">{{ t('classic_sidebar.currencies_rates') }}</a>
            <a class="nav-link task" @click="setActiveTab('settings', 'subscription')">{{ t('classic_sidebar.covely_license') }}</a>
            <a class="nav-link task" @click="setActiveTab('help')">{{ t('classic_sidebar.help_center') }}</a>
          </div>
        </div>
      </div>

      <!-- Help & Support Footer Link -->
      <div v-if="activeTab !== 'help'">
        <div class="group-divider"></div>
        <div class="nav-group" style="margin-bottom: 0;">
          <div class="nav-links">
            <a class="nav-link tool" @click="setActiveTab('help')">
              <span class="tool-icon">
                <HelpCircleOutline />
              </span> {{ t('classic_sidebar.help_and_support') }}
            </a>
          </div>
        </div>
      </div>

    </div>

    <!-- Retro Bottom Actions Panel -->
    <div class="classic-footer">
      <div v-if="activeTab !== 'dashboard'" class="back-home-link" @click="setActiveTab('dashboard')">
        <span class="arrow-left">◀</span> {{ t('classic_sidebar.back_to_main_menu') }}
      </div>
      <div class="action-buttons">
        <div class="action-btn-classic" :title="t('classic_sidebar.lock_vault')" @click="lock">
          <span class="action-icon">
            <LockClosedOutline />
          </span> {{ t('classic_sidebar.lock_action') }}
        </div>
        <div class="action-btn-classic" :title="t('classic_sidebar.go_to_dashboard')" @click="setActiveTab('dashboard')">
          <span class="action-icon">
            <HomeOutline />
          </span> {{ t('classic_sidebar.home_action') }}
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.classic-sidebar {
  display: flex;
  flex-direction: column;
  height: 100%;
  width: 240px;
  background: linear-gradient(to bottom, #f4f9ff 0%, #d8ebfc 40%, #c4e2fd 100%);
  border-right: 1px solid #7da7d9;
  font-family: "Candara", "Trebuchet MS", "Segoe UI", sans-serif;
  color: #1e395b;
  overflow: hidden;
  user-select: none;
}

/* Header Area styling */
.logo-area {
  padding: 20px 16px 10px 16px;
  cursor: pointer;
}

.ms-brand {
  font-size: 10px;
  text-transform: uppercase;
  font-weight: 800;
  letter-spacing: 0.12em;
  color: #6385a5;
  line-height: 1;
}

.money-brand {
  font-size: 24px;
  font-weight: 800;
  color: #0c3c84;
  letter-spacing: -0.02em;
  line-height: 1.1;
  margin-top: 2px;
}

.divider-dot {
  width: 100%;
  margin-top: 12px;
  border-bottom: 2px dotted #8faecf;
}

/* Scrollable container for links */
.sidebar-scrollable {
  flex: 1;
  overflow-y: auto;
  padding: 12px 16px;
  scrollbar-width: thin;
}

.section-badge {
  font-size: 11px;
  font-weight: 900;
  color: #3b5f90;
  letter-spacing: 0.08em;
  margin-bottom: 12px;
}

.nav-group {
  margin-bottom: 16px;
}

.group-title {
  font-size: 14px;
  font-weight: 800;
  color: #0c3c84;
  margin: 0 0 6px 0;
  letter-spacing: -0.01em;
}

.group-title.underlined {
  border-bottom: 1px solid #9dbcdb;
  padding-bottom: 3px;
  margin-bottom: 8px;
}

.nav-links {
  display: flex;
  flex-direction: column;
  gap: 3px;
}

/* Retro Hyperlink links styling */
.nav-link {
  font-size: 13px;
  color: #004dc0;
  text-decoration: none;
  cursor: pointer;
  padding: 2px 4px;
  border-radius: 3px;
  transition: all 0.15s ease;
  line-height: 1.3;
}

.nav-link:hover {
  text-decoration: underline;
  color: #002277;
}

.nav-link.highlight {
  font-weight: bold;
}

.nav-link.task {
  font-size: 12.5px;
  padding-left: 2px;
}

.nav-link.disabled {
  color: #8c9ba5 !important;
  cursor: not-allowed;
  opacity: 0.65;
  text-decoration: none !important;
}

.nav-link.disabled:hover {
  text-decoration: none !important;
}

.classic-sidebar.dark .nav-link.disabled {
  color: #556c83 !important;
}

.pro-lock-badge {
  font-size: 9px;
  background-color: #f0a020;
  color: #fff;
  padding: 0px 4px;
  border-radius: 3px;
  margin-left: 4px;
  font-weight: bold;
  vertical-align: middle;
  display: inline-block;
  line-height: 12px;
}

/* Caret indicators */
.caret {
  font-size: 10px;
  color: #557ca7;
  font-weight: bold;
}

.more-link {
  font-size: 12px;
  color: #557ca7;
  cursor: pointer;
  margin-top: 1px;
  padding-left: 4px;
}

.more-link:hover {
  text-decoration: underline;
}

/* Tool links style with small icons */
.nav-link.tool {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 12.5px;
}

.tool-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 14px;
  color: #5b87c0;
  width: 16px;
  height: 16px;
}

.group-divider {
  height: 1px;
  border-top: 1px solid #b7cfe6;
  margin: 12px 0;
}

/* Retro Footer styling */
.classic-footer {
  border-top: 1px solid #7da7d9;
  background-color: #c4e2fd;
  padding: 10px 16px;
}

.back-home-link {
  font-size: 12px;
  font-weight: bold;
  color: #0c3c84;
  cursor: pointer;
  margin-bottom: 8px;
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.back-home-link:hover {
  text-decoration: underline;
}

.arrow-left {
  font-size: 9px;
  color: #0c3c84;
}

.action-buttons {
  display: flex;
  justify-content: space-around;
  gap: 12px;
}

.action-btn-classic {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 700;
  color: #1e395b;
  cursor: pointer;
  padding: 4px 10px;
  background-color: #e4f2fe;
  border: 1px solid #7da7d9;
  border-radius: 4px;
  box-shadow: 0 1px 2px rgba(0, 0, 0, 0.05);
  transition: all 0.15s ease;
}

.action-btn-classic:hover {
  background-color: #ffffff;
  border-color: #004dc0;
  color: #004dc0;
}

.action-icon {
  font-size: 14px;
  display: flex;
  align-items: center;
}

/* ==========================================================================
   CLASSIC MIDNIGHT (DARK MODE OVERRIDES)
   ========================================================================== */
.classic-sidebar.dark {
  background: linear-gradient(to bottom, #0d1222 0%, #151e36 40%, #1a2544 100%);
  border-right: 1px solid #23355e;
  color: #92b0db;
}

.classic-sidebar.dark .money-brand {
  color: #e2f1ff;
  text-shadow: 0 2px 4px rgba(0, 0, 0, 0.4);
}

.classic-sidebar.dark .ms-brand {
  color: #4b6a96;
}

.classic-sidebar.dark .divider-dot {
  border-bottom-color: #23355e;
}

.classic-sidebar.dark .section-badge {
  color: #7b9ccb;
}

.classic-sidebar.dark .group-title {
  color: #8caff0;
}

.classic-sidebar.dark .group-title.underlined {
  border-bottom-color: #2a3c6d;
}

.classic-sidebar.dark .nav-link {
  color: #6da5ff;
}

.classic-sidebar.dark .nav-link:hover {
  color: #a4c9ff;
}

.classic-sidebar.dark .caret {
  color: #4b6a96;
}

.classic-sidebar.dark .more-link {
  color: #4b6a96;
}

.classic-sidebar.dark .tool-icon {
  color: #7ba6eb;
}

.classic-sidebar.dark .group-divider {
  border-top-color: #23355e;
}

.classic-sidebar.dark .classic-footer {
  border-top: 1px solid #23355e;
  background-color: #151e36;
}

.classic-sidebar.dark .back-home-link {
  color: #8caff0;
}

.classic-sidebar.dark .arrow-left {
  color: #8caff0;
}

.classic-sidebar.dark .action-btn-classic {
  background-color: #1e294b;
  border-color: #2e3f73;
  color: #92b0db;
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
}

.classic-sidebar.dark .action-btn-classic:hover {
  background-color: #2e3f73;
  border-color: #6da5ff;
  color: #ffffff;
}
</style>
