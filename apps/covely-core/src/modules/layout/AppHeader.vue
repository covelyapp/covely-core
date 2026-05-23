<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useNavigation } from '@/composables/useNavigation'
import {
  NLayoutHeader,
  NBreadcrumb,
  NBreadcrumbItem,
  NButton,
  NIcon,
  NDropdown,
} from 'naive-ui'
import { AddOutline, SearchOutline } from '@vicons/ionicons5'
import { computed } from 'vue'
import { usePreferences } from '@/composables/usePreferences'

const { t } = useI18n()
const { breadcrumbs } = useNavigation()
const { isDark, userName } = usePreferences()

const greeting = computed(() => {
  const hour = new Date().getHours()
  if (hour < 12) return t('header.good_morning')
  if (hour < 18) return t('header.good_afternoon')
  return t('header.good_evening')
})

const emit = defineEmits<{
  'new-transaction': []
  'new-account': []
  'new-import': []
  'open-search': []
}>()

const newOptions = computed(() => [
  { label: t('header.new_transaction'), key: 'transaction' },
  { label: t('header.new_account'), key: 'account' },
  { label: t('header.import_data'), key: 'import' },
])

function handleNewSelect(key: string) {
  if (key === 'transaction') emit('new-transaction')
  if (key === 'account') emit('new-account')
  if (key === 'import') emit('new-import')
}
</script>

<template>
  <NLayoutHeader bordered class="app-header">
    <div class="header-container">
      <div class="left-section">
        <NBreadcrumb separator=">">
          <NBreadcrumbItem v-for="crumb in breadcrumbs" :key="crumb">
            {{ crumb }}
          </NBreadcrumbItem>
        </NBreadcrumb>
        
        <div class="greeting-area">
          <h2 class="greeting-title" :class="{ 'dark': isDark }">{{ greeting }}, {{ userName }}</h2>
          <span class="greeting-subtitle" :class="{ 'dark': isDark }">
            {{ $t('header.greeting_subtitle') }}
          </span>
        </div>
      </div>

      <div class="right-section">
        <NButton quaternary circle class="search-trigger" @click="emit('open-search')">
          <template #icon>
            <NIcon><SearchOutline /></NIcon>
          </template>
        </NButton>

        <NDropdown trigger="click" :options="newOptions" @select="handleNewSelect">
          <NButton type="primary" size="large" round class="new-button">
            <template #icon>
              <NIcon><AddOutline /></NIcon>
            </template>
            {{ $t('header.new_btn') }}
          </NButton>
        </NDropdown>
      </div>
    </div>
  </NLayoutHeader>
</template>

<style scoped>
.app-header {
  padding: 16px 24px;
  background-color: transparent;
}

.header-container {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.greeting-area {
  margin-top: 8px;
}

.greeting-title {
  margin: 0;
  font-weight: 800;
  font-size: 24px;
  color: #1a1a2e;
}

.greeting-title.dark {
  color: #ffffff;
}

.greeting-subtitle {
  font-size: 14px;
  color: #6b7280;
}

.greeting-subtitle.dark {
  color: #9ca3af;
}

.left-section {
  display: flex;
  flex-direction: column;
}

.new-button {
  padding: 0 24px;
  font-weight: 700;
  box-shadow: 0 4px 12px rgba(99, 102, 241, 0.2);
}

.right-section {
  display: flex;
  align-items: center;
  gap: 12px;
}

.search-trigger {
  font-size: 20px;
  color: #6b7280;
}

:deep(.n-breadcrumb-item__link) {
  color: #9ca3af !important;
  font-weight: 500;
}

:deep(.n-breadcrumb-item:last-child .n-breadcrumb-item__link) {
  color: v-bind("isDark ? '#ffffff' : '#1a1a2e'") !important;
  font-weight: 600;
}

:deep(.n-breadcrumb-separator) {
  color: #9ca3af !important;
}
</style>
