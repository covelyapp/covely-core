<script setup lang="ts">
import { useNavigation } from '@/composables/useNavigation'
import {
  NLayoutSider,
  NIcon,
  NSpace,
  NTooltip
} from 'naive-ui'
import {
  HomeOutline,
  SwapHorizontalOutline,
  CardOutline,
  WalletOutline,
  BarChartOutline,
  CalendarOutline,
  PieChartOutline,
  SettingsOutline,
  HelpCircleOutline,
  LockClosedOutline
} from '@vicons/ionicons5'
import { usePreferences } from '@/composables/usePreferences'
import { useAuth } from '@/modules/auth/useAuth'
import logoUrl from '@/assets/logo.png'

const { activeTab, setActiveTab } = useNavigation()
const { isDark } = usePreferences()
const { lock } = useAuth()

declare const __APP_VERSION__: string
const appVersion = __APP_VERSION__

const menuOptions = [
  { labelKey: 'nav.dashboard', key: 'dashboard', icon: HomeOutline },
  { labelKey: 'nav.accounts', key: 'accounts', icon: CardOutline },
  { labelKey: 'nav.transactions', key: 'transactions', icon: SwapHorizontalOutline },
  { labelKey: 'nav.budgets', key: 'budget', icon: WalletOutline },
  { labelKey: 'nav.wealth', key: 'wealth', icon: BarChartOutline },
  { labelKey: 'nav.recurring', key: 'recurring', icon: CalendarOutline },
  { labelKey: 'nav.reports', key: 'reports', icon: PieChartOutline },
  { labelKey: 'nav.settings', key: 'settings', icon: SettingsOutline },
]

function handleSelect(key: string) {
  setActiveTab(key)
}
</script>

<template>
  <NLayoutSider collapse-mode="width" :collapsed="true" :collapsed-width="88" :width="88" bordered class="main-sidebar">
    <div class="sidebar-wrapper" :style="{ backgroundColor: isDark ? '#18181c' : '#ffffff' }">
      <div class="logo-area">
        <img :src="logoUrl" class="logo-img" alt="Covely Logo" />
        <div class="logo-version" :class="{ 'dark': isDark }">v{{ appVersion }}</div>
      </div>

      <!-- Custom Navigation List -->
      <div class="sidebar-menu">
        <div
v-for="item in menuOptions" :key="item.key" class="menu-item"
          :class="{ 'is-active': activeTab === item.key }" @click="handleSelect(item.key)">
          <div class="icon-container" :class="{ 'dark': isDark }">
            <NIcon :size="22">
              <component :is="item.icon" />
            </NIcon>
            <span class="icon-label" :class="{ 'dark': isDark }">{{ $t(item.labelKey) }}</span>
          </div>
        </div>
      </div>

      <!-- Footer Actions -->
      <div class="footer-area">
        <NSpace vertical align="center" size="large">
          <NTooltip placement="right" trigger="hover">
            <template #trigger>
              <div class="footer-btn" :class="{ 'dark': isDark }" @click="lock">
                <NIcon size="24" class="footer-icon lock-icon">
                  <LockClosedOutline />
                </NIcon>
              </div>
            </template>
            {{ $t('auth.lock_vault') || 'Lock Vault' }}
          </NTooltip>

          <NTooltip placement="right" trigger="hover">
            <template #trigger>
              <div class="footer-btn" :class="{ 'dark': isDark, 'is-active': activeTab === 'help' }" @click="setActiveTab('help')">
                <NIcon size="28" class="footer-icon">
                  <HelpCircleOutline />
                </NIcon>
              </div>
            </template>
            {{ $t('nav.help') || 'Help & Support' }}
          </NTooltip>
        </NSpace>
      </div>
    </div>
  </NLayoutSider>
</template>

<style scoped>
.main-sidebar {
  z-index: 100;
  overflow: hidden !important;
}

.sidebar-wrapper {
  height: 100%;
  display: flex;
  flex-direction: column;
  padding: 24px 0;
  width: 88px;
  overflow: hidden;
  transition: background-color 0.2s;
}

.logo-area {
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  width: 88px;
  margin-bottom: 24px;
  gap: 6px;
}

.logo-img {
  width: 44px;
  height: 44px;
  object-fit: contain;
  border-radius: 12px;
  filter: drop-shadow(0 4px 12px rgba(16, 185, 129, 0.15));
}

.logo-version {
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: #b0b3c6;
  text-align: center;
  user-select: none;
}

.logo-version.dark {
  color: #4b5563;
}

.sidebar-menu {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 4px;
  width: 88px;
}

.menu-item {
  width: 88px;
  height: 64px;
  display: flex;
  justify-content: center;
  align-items: center;
  cursor: pointer;
  transition: all 0.2s ease;
  position: relative;
}

.icon-container {
  width: 64px;
  height: 56px;
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 3px;
  border-radius: 12px;
  color: #9ca3af;
  transition: all 0.2s ease;
}

.icon-container.dark {
  color: #6b7280;
}

.icon-label {
  font-size: 9px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: #9ca3af;
  text-align: center;
  line-height: 1;
  transition: color 0.2s;
  user-select: none;
}

.icon-label.dark {
  color: #6b7280;
}

.menu-item:hover .icon-label {
  color: #1a1a2e;
}

.menu-item:hover .icon-label.dark {
  color: #ffffff;
}

.menu-item.is-active .icon-label {
  color: #10b981;
}

.menu-item.is-active .icon-label.dark {
  color: #10b981;
}

.menu-item:hover .icon-container {
  background-color: #f3f4f6;
  color: #1a1a2e;
}

.menu-item:hover .icon-container.dark {
  background-color: #26262a;
  color: #ffffff;
}

.menu-item.is-active .icon-container {
  background-color: #ecfdf5;
  color: #10b981;
}

.menu-item.is-active .icon-container.dark {
  background-color: rgba(16, 185, 129, 0.15);
  color: #10b981;
}

/* Active indicator line */
.menu-item.is-active::after {
  content: '';
  position: absolute;
  left: 0;
  top: 15%;
  height: 70%;
  width: 3px;
  background-color: #10b981;
  border-radius: 0 4px 4px 0;
}

.footer-area {
  padding-bottom: 12px;
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 88px;
}

.footer-btn {
  width: 48px;
  height: 48px;
  display: flex;
  justify-content: center;
  align-items: center;
  border-radius: 12px;
  cursor: pointer;
  transition: background-color 0.2s;
}

.footer-btn:hover {
  background-color: #f3f4f6;
}

.footer-btn.dark:hover {
  background-color: #26262a;
}

.footer-icon {
  color: #9ca3af;
  transition: color 0.2s;
}

.lock-icon:hover {
  color: #f87171 !important;
}

.footer-btn:hover .footer-icon {
  color: #1a1a2e;
}

.footer-btn.dark:hover .footer-icon {
  color: #ffffff;
}
</style>
