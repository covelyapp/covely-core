<script setup lang="ts">
import { ref, computed } from 'vue'
import {
  NGrid,
  NGridItem,
  NCard,
  NCollapse,
  NCollapseItem,
  NButton,
  NIcon,
  NText,
  NH2,
  NH3,
  NP,
  NSpace,
  NModal,
  NForm,
  NFormItem,
  NInput,
  NSelect,
  useMessage
} from 'naive-ui'
import { openUrl } from '@tauri-apps/plugin-opener'
import {
  BookOutline,
  ShieldCheckmarkOutline,
  MailOutline,
  InformationCircleOutline,
  RocketOutline
} from '@vicons/ionicons5'
import { usePreferences } from '@/composables/usePreferences'
import { useI18n } from 'vue-i18n'

const { t } = useI18n()
const { isDark } = usePreferences()
const message = useMessage()

// ── Support Modal State ──────────────────────────────────────────────────────
const showSupportModal = ref(false)
const supportForm = ref({
  topic: 'general',
  message: ''
})

const topicOptions = computed(() => [
  { label: t('help.modal.topics.general'), value: 'general' },
  { label: t('help.modal.topics.bug'), value: 'bug' },
  { label: t('help.modal.topics.feature'), value: 'feature' }
])

declare const __APP_VERSION__: string
const appVersion = __APP_VERSION__

const faqs = computed(() => [
  {
    title: t('help.faqs.import.q'),
    content: t('help.faqs.import.a')
  },
  {
    title: t('help.faqs.import_transfers.q'),
    content: t('help.faqs.import_transfers.a')
  },
  {
    title: t('help.faqs.security.q'),
    content: t('help.faqs.security.a')
  },
  {
    title: t('help.faqs.backup.q'),
    content: t('help.faqs.backup.a')
  },
  {
    title: t('help.faqs.currency.q'),
    content: t('help.faqs.currency.a')
  },
  {
    title: t('help.faqs.recurring.q'),
    content: t('help.faqs.recurring.a')
  },
  {
    title: t('help.faqs.rollover.q'),
    content: t('help.faqs.rollover.a')
  },
  {
    title: t('help.faqs.windows_install.q'),
    content: t('help.faqs.windows_install.a')
  },
  {
    title: t('help.faqs.classic_layout.q'),
    content: t('help.faqs.classic_layout.a')
  }
])

function handleEmailSupport() {
  showSupportModal.value = true
}

async function submitSupportRequest() {
  const { topic, message: userMsg } = supportForm.value
  
  const subject = `Covely Support: ${topic.toUpperCase()} - ${new Date().toLocaleDateString()}`
  
  // Build body with system info
  const systemInfo = [
    `\n\n--- System Info ---`,
    `App Version: ${appVersion}`,
    `Platform: ${navigator.platform}`,
    `User Agent: ${navigator.userAgent}`,
    `Timestamp: ${new Date().toISOString()}`
  ].join('\n')

  const body = `${userMsg}${systemInfo}`
  
  const mailtoUrl = `mailto:covelysupport@ourcrmonline.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  
  try {
    await openUrl(mailtoUrl)
    showSupportModal.value = false
    supportForm.value.message = ''
    message.success(t('help.modal.opening_client'))
  } catch (err) {
    console.error('Failed to open mail client:', err)
    message.error(t('help.modal.failed'))
  }
}
</script>

<template>
  <div class="help-page" :class="{ 'dark-mode': isDark }">
    <div class="header-section">
      <NH2 class="page-title">{{ $t('help.title') }}</NH2>
      <NText depth="3" class="page-subtitle">{{ $t('help.subtitle') }}</NText>
    </div>

    <NGrid :cols="2" x-gap="24" y-gap="24" responsive="screen">
      <!-- Left Column: Getting Started & FAQ -->
      <NGridItem :span="2" :m-span="1">
        <NSpace vertical :size="24">
          <!-- Getting Started -->
          <NCard :title="$t('help.getting_started')" :bordered="false" class="help-card">
            <template #header-extra>
              <NIcon size="24" color="#10b981"><RocketOutline /></NIcon>
            </template>
            <NSpace vertical :size="16">
              <div class="guide-item">
                <div class="guide-number">1</div>
                <div>
                  <NH3 class="guide-title">{{ $t('help.guides.accounts_title') }}</NH3>
                  <NP depth="3">{{ $t('help.guides.accounts_desc') }}</NP>
                </div>
              </div>
              <div class="guide-item">
                <div class="guide-number">2</div>
                <div>
                  <NH3 class="guide-title">{{ $t('help.guides.import_title') }}</NH3>
                  <NP depth="3">{{ $t('help.guides.import_desc') }}</NP>
                </div>
              </div>
              <div class="guide-item">
                <div class="guide-number">3</div>
                <div>
                  <NH3 class="guide-title">{{ $t('help.guides.categories_title') }}</NH3>
                  <NP depth="3">{{ $t('help.guides.categories_desc') }}</NP>
                </div>
              </div>
              <div class="guide-item">
                <div class="guide-number">4</div>
                <div>
                  <NH3 class="guide-title">{{ $t('help.guides.rollover_title') }}</NH3>
                  <NP depth="3">{{ $t('help.guides.rollover_desc') }}</NP>
                </div>
              </div>
            </NSpace>
          </NCard>

          <!-- FAQ Section -->
          <NCard :title="$t('help.faq_title')" :bordered="false" class="help-card">
            <template #header-extra>
              <NIcon size="24" color="#6366f1"><BookOutline /></NIcon>
            </template>
            <NCollapse arrow-placement="right">
              <NCollapseItem v-for="faq in faqs" :key="faq.title" :title="faq.title" :name="faq.title">
                <NText depth="3" style="white-space: pre-wrap;">{{ faq.content }}</NText>
              </NCollapseItem>
            </NCollapse>
          </NCard>
        </NSpace>
      </NGridItem>

      <!-- Right Column: Support & Info -->
      <NGridItem :span="2" :m-span="1">
        <NSpace vertical :size="24">
          <!-- Security Info -->
          <NCard :title="$t('help.security_title')" :bordered="false" class="help-card security-card">
            <template #header-extra>
              <NIcon size="24" color="#f59e0b"><ShieldCheckmarkOutline /></NIcon>
            </template>
            <NP depth="3">
              {{ $t('help.security_desc') }}
            </NP>
            <ul class="security-list">
              <li><NText depth="3">{{ $t('help.security_list.local_db') }}</NText></li>
              <li><NText depth="3">{{ $t('help.security_list.encryption') }}</NText></li>
              <li><NText depth="3">{{ $t('help.security_list.no_tracking') }}</NText></li>
            </ul>
          </NCard>

          <!-- Contact Support -->
          <NCard :title="$t('help.still_need_help')" :bordered="false" class="help-card support-card">
            <template #header-extra>
              <NIcon size="24" color="#ef4444"><MailOutline /></NIcon>
            </template>
            <NP depth="3" style="margin-bottom: 20px;">
              {{ $t('help.support_desc') }}
            </NP>
            <NButton type="primary" block secondary @click="handleEmailSupport">
              <template #icon>
                <NIcon><MailOutline /></NIcon>
              </template>
              {{ $t('help.contact_support') }}
            </NButton>
          </NCard>

          <!-- App Info -->
          <div class="app-info-section">
            <NSpace align="center" justify="center" :size="8">
              <NIcon size="18" depth="3"><InformationCircleOutline /></NIcon>
              <NText depth="3">{{ $t('help.app_info', { version: appVersion }) }}</NText>
            </NSpace>
          </div>
        </NSpace>
      </NGridItem>
    </NGrid>

    <!-- Support Modal -->
    <NModal v-model:show="showSupportModal" preset="card" :title="$t('help.modal.title')" style="width: 500px; max-width: 90vw">
      <NForm :model="supportForm">
        <NFormItem :label="$t('help.modal.topic')">
          <NSelect v-model:value="supportForm.topic" :options="topicOptions" />
        </NFormItem>
        <NFormItem :label="$t('help.modal.message')">
          <NInput 
            v-model:value="supportForm.message" 
            type="textarea" 
            :placeholder="$t('help.modal.placeholder')" 
            :autosize="{ minRows: 4, maxRows: 8 }"
          />
        </NFormItem>
        
        <NSpace justify="end" style="margin-top: 12px">
          <NButton @click="showSupportModal = false">{{ $t('help.modal.cancel') }}</NButton>
          <NButton type="primary" :disabled="!supportForm.message.trim()" @click="submitSupportRequest">
            {{ $t('help.modal.send') }}
          </NButton>
        </NSpace>
      </NForm>
    </NModal>
  </div>
</template>

<style scoped>
.help-page {
  padding: 40px;
  max-width: 1200px;
  margin: 0 auto;
}

.header-section {
  margin-bottom: 48px;
  text-align: center;
}

.page-title {
  margin: 0 0 8px 0;
  font-weight: 800;
  letter-spacing: -0.02em;
}

.page-subtitle {
  font-size: 1.1rem;
}

.help-card {
  border-radius: 20px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05), 0 2px 4px -1px rgba(0, 0, 0, 0.03);
  overflow: hidden;
  border: 1px solid #e5e7eb;
}

:deep(.n-card__content) {
  padding: 24px !important;
}

:deep(.n-card-header__main) {
  font-weight: 700 !important;
  font-size: 1.1rem !important;
}

.guide-item {
  display: flex;
  gap: 16px;
  align-items: flex-start;
}

.guide-number {
  width: 28px;
  height: 28px;
  background: #f3f4f6;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  color: #374151;
  flex-shrink: 0;
  margin-top: 4px;
}

.guide-title {
  margin: 0 0 4px 0;
  font-size: 1rem;
  font-weight: 600;
}

.security-list {
  padding-left: 20px;
  margin: 12px 0 0 0;
}

.security-list li {
  margin-bottom: 6px;
}

.app-info-section {
  margin-top: 12px;
  text-align: center;
  opacity: 0.6;
}

.support-card {
  background: linear-gradient(135deg, #ffffff 0%, #fef2f2 100%);
  border: 1px solid #fee2e2;
}

/* Dark mode adjustments */
.help-page.dark-mode :deep(.n-card.help-card) {
  background-color: #18181c;
  border-color: #2e2e32;
}

.help-page.dark-mode :deep(.n-card.support-card) {
  background: linear-gradient(135deg, #18181c 0%, #2a1212 100%);
  border-color: #451a1a;
}

.help-page.dark-mode .guide-number {
  background-color: #26262a;
  color: #d1d5db;
}
</style>
