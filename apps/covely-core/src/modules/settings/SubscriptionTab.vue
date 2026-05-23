<script setup lang="ts">
import { NCard, NButton, NSpace, NText, NH3, NGi, NGrid, NIcon, NList, NListItem, NThing } from 'naive-ui'
import { CheckmarkCircleOutline, RocketOutline, DiamondOutline, CartOutline, RefreshOutline } from '@vicons/ionicons5'
import { useSubscription } from '@/services/subscriptionService'
import { ref, onMounted } from 'vue'
import { invoke } from '@tauri-apps/api/core'
import { NInput, NAlert, NDivider, NSpin } from 'naive-ui'
import { openUrl } from '@tauri-apps/plugin-opener'

const {
  tier,
  isPro,
  licensePayload,
  lastError,
  isSyncing,
  needsSync,
  checkLicense,
  activatePro,
  purchase,
  getButtonStyle,
  syncLicenseWithServer
} = useSubscription()

const email = ref('')
const activating = ref(false)
const purchasing = ref(false)
const machineId = ref('')

onMounted(async () => {
  console.log('[SubscriptionTab] Mounting and checking license...');
  await checkLicense();
  machineId.value = await invoke('get_machine_id')
  if (tier.value === 'free') {
    syncLicenseWithServer().catch(() => { })
  }
})

async function handleActivate() {
  if (!email.value) return
  activating.value = true
  try {
    await activatePro(email.value)
  } catch (e) {
    // Error is handled in the service
  } finally {
    activating.value = false
  }
}

async function handlePurchase() {
  if (!email.value) return
  purchasing.value = true
  try {
    const result = await purchase(email.value)
    if (result && typeof result === 'string') {
      await openUrl(result)
    }
  } catch (e) {
    // Error handled in service
  } finally {
    purchasing.value = false
  }
}

const proFeatures = [
  'Advanced Spending Reports (Heatmap, Forecast, Merchants)',
  'Detailed Wealth Allocation Drilldowns',
  'Full Dashboard History (Free: 1 Month or last 5 imports)',
  'Unlimited Automation Rules (Free: 20 Rules)',
  'Priority Support & Early Access'
]
</script>

<template>
  <div class="subscription-tab">
    <div class="header-section">
      <NH3>Plan & Billing</NH3>
      <p class="subtitle">Manage your subscription and unlock premium power features.</p>
    </div>

    <NGrid :cols="2" :x-gap="24" style="margin-top: 24px">
      <NGi>
        <NCard title="Current Plan" :segmented="{ content: true }">
          <NSpace vertical size="large">
            <NSpace align="center" justify="space-between">
              <div :class="['tier-badge', tier]">
                <NIcon :size="20">
                  <RocketOutline v-if="tier === 'free'" />
                  <DiamondOutline v-else />
                </NIcon>
                <span>{{ tier.toUpperCase() }}</span>
              </div>
              <NText depth="3" style="font-size: 0.75rem" class="mono">ID: {{ machineId }}</NText>
            </NSpace>

            <NAlert v-if="needsSync" type="warning" size="small" style="margin-top: 12px">
              License needs to be refreshed. Syncing in background...
            </NAlert>

            <div v-if="!isPro" class="upgrade-cta">
              <NAlert v-if="lastError" type="error" :title="lastError" style="margin-bottom: 16px" />

              <NText strong>Ready for more?</NText>
              <p>Unlock Covely Pro for lifetime access. Purchase once, own forever.</p>

              <NSpace vertical size="medium">
                <NInput v-model:value="email" placeholder="Enter your billing email" />

                <NButton type="primary" block size="large" :loading="purchasing" @click="handlePurchase">
                  <template #icon>
                    <NIcon>
                      <component :is="getButtonStyle().icon === 'logo-apple' ? DiamondOutline : CartOutline" />
                    </NIcon>
                  </template>
                  {{ getButtonStyle().label }}
                </NButton>

                <NDivider title-placement="center" style="margin: 8px 0; font-size: 0.7rem; opacity: 0.5;">
                  OR ACTIVATE EXISTING
                </NDivider>

                <NButton secondary block :loading="activating" @click="handleActivate">
                  Activate This Device
                </NButton>

                <NText depth="3" style="font-size: 0.8rem; text-align: center; display: block;">
                  Purchased already? Activation happens automatically when you return to the app.
                </NText>
              </NSpace>
            </div>

            <div v-else class="pro-status">
              <NText type="success" strong>Pro Active</NText>
              <NList :bordered="false" size="small" style="margin: 8px 0">
                <NListItem>
                  <NThing title="Associated Email" :description="licensePayload?.customer_email" />
                </NListItem>
                <NListItem>
                  <NThing title="License ID" :description="licensePayload?.license_id" />
                </NListItem>
              </NList>

              <NDivider style="margin: 12px 0" />

              <NSpace justify="space-between" align="center">
                <NText depth="3" style="font-size: 0.75rem">
                  Last Checked: {{ isSyncing ? 'Syncing...' : 'Just now' }}
                </NText>
                <NButton text type="primary" size="tiny" :loading="isSyncing" @click="syncLicenseWithServer">
                  <template #icon>
                    <NIcon>
                      <RefreshOutline />
                    </NIcon>
                  </template>
                  Sync Now
                </NButton>
              </NSpace>
            </div>
          </NSpace>

          <template v-if="isSyncing" #footer>
            <NSpace align="center" justify="center" style="padding: 12px">
              <NSpin size="small" />
              <NText depth="3">Verifying payment status...</NText>
            </NSpace>
          </template>
        </NCard>
      </NGi>

      <NGi>
        <NCard title="Pro Features" :segmented="{ content: true }">
          <NList :bordered="false" size="small">
            <NListItem v-for="feat in proFeatures" :key="feat">
              <NSpace align="center" :size="8">
                <NIcon color="#18a058">
                  <CheckmarkCircleOutline />
                </NIcon>
                <NText>{{ feat }}</NText>
              </NSpace>
            </NListItem>
          </NList>

          <div style="margin-top: 24px; text-align: center;">
            <NText depth="3" style="font-size: 0.85rem italic">
              "Private, powerful, and perpetual. No monthly fees."
            </NText>
          </div>
        </NCard>
      </NGi>
    </NGrid>
  </div>
</template>

<style scoped>
.subscription-tab {
  max-width: 900px;
}

.header-section {
  margin-bottom: 24px;
}

.subtitle {
  color: #666e85;
  margin-top: 4px;
}

.tier-badge {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 16px;
  border-radius: 20px;
  font-weight: 700;
  font-size: 0.9rem;
}

.tier-badge.free {
  background: #f5f5f7;
  color: #1a1a2e;
}

.tier-badge.pro {
  background: linear-gradient(135deg, #1a1a2e 0%, #3a3a5e 100%);
  color: #ffd700;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

.upgrade-cta p,
.pro-status p {
  font-size: 0.9rem;
  color: #666e85;
  margin: 8px 0 16px;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
}
</style>
