<script setup lang="ts">
import {
  NForm,
  NFormItem,
  NSelect,
  NSpace,
  NCard,
  NH3,
  NText,
  NInput,
  NSwitch,
  useMessage
} from 'naive-ui'
import { useI18n } from 'vue-i18n'
import { computed } from 'vue'
import { useSubscription } from '@/services/subscriptionService'
import { usePreferences } from '@/composables/usePreferences'
import { useFormatting } from '@/services/formattingService'

const { locale: i18nLocale, t } = useI18n()
const { preferences, updatePreference } = usePreferences()
const { formatCurrency, formatDate, formatNumber } = useFormatting()
const {} = useSubscription()
const message = useMessage()

const languageOptions = [
  { label: 'English', value: 'en' },
  { label: '简体中文', value: 'zh' },
  { label: '繁體中文', value: 'zh-tw' },
  { label: '日本語', value: 'ja' },
  { label: 'Español', value: 'es' }
]

const currencyOptions = [
  { label: 'AUD ($)', value: 'AUD' },
  { label: 'USD ($)', value: 'USD' },
  { label: 'EUR (€)', value: 'EUR' },
  { label: 'GBP (£)', value: 'GBP' },
  { label: 'JPY (¥)', value: 'JPY' }
]

const localeOptions = [
  { label: 'Australia (en-AU)', value: 'en-AU' },
  { label: 'United States (en-US)', value: 'en-US' },
  { label: 'United Kingdom (en-GB)', value: 'en-GB' },
  { label: 'Germany (de-DE)', value: 'de-DE' }
]

const themeOptions = computed(() => [
  { label: t('settings.themes.system'), value: 'system' },
  { label: t('settings.themes.light'), value: 'light' },
  { label: t('settings.themes.dark'), value: 'dark' }
])

const menuStyleOptions = computed(() => [
  { label: t('settings.menu_layouts.modern'), value: 'modern' },
  { label: t('settings.menu_layouts.classic'), value: 'classic' }
])

const dateFormatOptions = [
  { label: 'DD/MM/YYYY (e.g. 25/12/2024)', value: 'dd/MM/yyyy' },
  { label: 'MM/DD/YYYY (e.g. 12/25/2024)', value: 'MM/dd/yyyy' },
  { label: 'YYYY-MM-DD (e.g. 2024-12-25)', value: 'yyyy-MM-dd' }
]

async function handleUpdate(key: string, value: string) {
  try {
    await updatePreference(key, value)
    if (key === 'app_language') {
      i18nLocale.value = value
    }
    message.success(t('settings.pref_updated'))
  } catch (e) {
    message.error(t('settings.pref_failed'))
  }
}

const previewDate = new Date()
const previewAmount = 123456 // $1,234.56

declare const __APP_VERSION__: string
const appVersion = __APP_VERSION__
</script>

<template>
  <div class="preferences-tab">
    <NSpace vertical size="large">
      <section>
        <NH3>{{ $t('settings.user_profile') }}</NH3>
        <NText depth="3">{{ $t('settings.profile_desc') }}</NText>
        
        <NCard :title="$t('settings.identity')" style="margin-top: 16px">
          <NForm label-placement="left" label-width="150" style="max-width: 600px">
            <NFormItem :label="$t('settings.display_name')">
              <NInput
                v-model:value="preferences.user_name"
                :placeholder="$t('settings.enter_name')"
                @blur="handleUpdate('user_name', preferences.user_name)"
                @keydown.enter="handleUpdate('user_name', preferences.user_name)"
              />
            </NFormItem>
          </NForm>
        </NCard>
      </section>

      <section>
        <NH3>{{ $t('settings.general_settings') }}</NH3>
        <NText depth="3">{{ $t('settings.general_desc') }}</NText>
        
        <NCard :title="$t('settings.regional')" style="margin-top: 16px">
          <NForm label-placement="left" label-width="150" style="max-width: 600px">
            <NFormItem :label="$t('settings.app_language')">
              <NSelect
                v-model:value="preferences.app_language"
                :options="languageOptions"
                @update:value="(v) => handleUpdate('app_language', v)"
              />
            </NFormItem>
            
            <NFormItem :label="$t('settings.default_currency')">
              <NSelect
                v-model:value="preferences.currency"
                :options="currencyOptions"
                @update:value="(v) => handleUpdate('currency', v)"
              />
            </NFormItem>
            
            <NFormItem :label="$t('settings.locale')">
              <NSelect
                v-model:value="preferences.locale"
                :options="localeOptions"
                @update:value="(v) => handleUpdate('locale', v)"
              />
              <template #feedback>
                {{ $t('settings.preview') }}: {{ formatNumber(1234.56) }}
              </template>
            </NFormItem>

            <NFormItem :label="$t('settings.date_format')">
              <NSelect
                v-model:value="preferences.date_format"
                :options="dateFormatOptions"
                @update:value="(v) => handleUpdate('date_format', v)"
              />
              <template #feedback>
                {{ $t('settings.preview') }}: {{ formatDate(previewDate) }}
              </template>
            </NFormItem>
          </NForm>
        </NCard>
      </section>

      <section>
        <NH3>{{ $t('settings.appearance') }}</NH3>
        <NText depth="3">{{ $t('settings.appearance_desc') }}</NText>
        
        <NCard :title="$t('settings.appearance')" style="margin-top: 16px">
          <NForm label-placement="left" label-width="150" style="max-width: 600px">
            <NFormItem :label="$t('settings.visual_theme')">
              <NSelect
                v-model:value="preferences.theme"
                :options="themeOptions"
                @update:value="(v) => handleUpdate('theme', v)"
              />
            </NFormItem>

            <NFormItem :label="$t('settings.menu_layout')">
              <NSelect
                v-model:value="preferences.menu_style"
                :options="menuStyleOptions"
                @update:value="(v) => handleUpdate('menu_style', v)"
              />
            </NFormItem>
          </NForm>
        </NCard>

        <NCard :title="$t('settings.updates')" style="margin-top: 16px">
          <div style="display: flex; justify-content: space-between; align-items: center">
            <div>
              <NText strong>{{ $t('settings.check_for_updates') }}</NText>
              <div style="font-size: 0.85rem; color: #666e85">{{ $t('settings.check_for_updates_desc') }}</div>
            </div>
            <NSwitch 
              :value="preferences.check_for_updates !== 'false'" 
              @update:value="(v) => handleUpdate('check_for_updates', String(v))"
            />
          </div>
        </NCard>
      </section>

      <section>
        <NH3>{{ $t('settings.notifications') }}</NH3>
        <NText depth="3">{{ $t('settings.notifications_desc') }}</NText>
        
        <NCard :title="$t('settings.notifications')" style="margin-top: 16px">
          <div style="display: flex; justify-content: space-between; align-items: center">
            <div>
              <NText strong>{{ $t('settings.budget_alerts') }}</NText>
              <div style="font-size: 0.85rem; color: #666e85">{{ $t('settings.budget_alerts_desc') }}</div>
            </div>
            <NSwitch 
              :value="preferences.enable_budget_alerts !== 'false'" 
              @update:value="(v) => handleUpdate('enable_budget_alerts', String(v))"
            />
          </div>
        </NCard>
      </section>

      <section>
        <NH3>{{ $t('settings.security') }}</NH3>
        <NText depth="3">{{ $t('settings.security_desc') }}</NText>
        
        <NCard :title="$t('settings.biometric_auth')" style="margin-top: 16px">
          <div style="display: flex; justify-content: space-between; align-items: center">
            <div>
              <NText strong>{{ $t('settings.enable_biometric') }}</NText>
              <div style="font-size: 0.85rem; color: #666e85">{{ $t('settings.biometric_desc') }}</div>
            </div>
            <NSwitch 
              :value="preferences.auth_biometric_enabled === 'true'" 
              @update:value="(v) => handleUpdate('auth_biometric_enabled', String(v))"
            />
          </div>
        </NCard>
      </section>

      <section>
        <NH3>{{ $t('settings.sample_preview') }}</NH3>
        <NCard>
          <div style="display: flex; gap: 48px">
            <div>
              <NText depth="3">{{ $t('common.currency') }}</NText>
              <div style="font-size: 20px; font-weight: bold">{{ formatCurrency(previewAmount) }}</div>
            </div>
            <div>
              <NText depth="3">{{ $t('common.date') }}</NText>
              <div style="font-size: 20px; font-weight: bold">{{ formatDate(previewDate) }}</div>
            </div>
            <div>
              <NText depth="3">{{ $t('common.number') }}</NText>
              <div style="font-size: 20px; font-weight: bold">{{ formatNumber(9876.54) }}</div>
            </div>
          </div>
        </NCard>
      </section>
      <section>
        <NH3>{{ $t('settings.about') }}</NH3>
        <NCard style="margin-top: 16px">
          <div style="display: flex; align-items: center; gap: 16px">
            <div style="font-size: 2.2rem">💙</div>
            <div>
              <div style="font-size: 1rem; font-weight: 700; color: #1a1a2e">Covely Finance</div>
              <div style="font-size: 0.85rem; color: #8c8fa8; margin-top: 2px">{{ $t('settings.version') }} {{ appVersion }}</div>
              <div style="font-size: 0.78rem; color: #b0b3c6; margin-top: 4px">{{ $t('settings.about_tagline') }}</div>
            </div>
          </div>
        </NCard>
      </section>
    </NSpace>
  </div>
</template>

<style scoped>
.preferences-tab {
  max-width: 900px;
}
section {
  margin-bottom: 32px;
}
</style>
