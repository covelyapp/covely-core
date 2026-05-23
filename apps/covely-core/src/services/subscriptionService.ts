import { ref, computed } from 'vue';

export type AppTier = 'free' | 'pro';

export interface LicensePayload {
  license_id: string;
  customer_email: string;
  tier: string;
  machine_id: string;
  issued_at: string;
  expires_at: string;
}

export interface LicenseData {
  payload_b64: string;
  signature_b64: string;
}

const tier = ref<AppTier>('free');
const licensePayload = ref<LicensePayload | null>(null);
const lastError = ref<string | null>(null);
const isInitializing = ref(false);
const isSyncing = ref(false);
const needsSync = ref(false);

export function useSubscription() {
  const isPro = computed(() => false);
  const isFree = computed(() => true);

  async function checkLicense() {}
  async function activatePro(email: string) {}
  async function purchase(email: string): Promise<string | void> {}
  async function saveLicenseData(data: LicenseData, triggerSync = true) {}
  async function syncLicenseWithServer() {}

  return {
    tier,
    isPro,
    isFree,
    licensePayload,
    lastError,
    isInitializing,
    isSyncing,
    needsSync,
    checkLicense,
    activatePro,
    purchase,
    getButtonStyle: () => ({ label: 'Upgrade to Pro' }),
    saveLicenseData,
    syncLicenseWithServer
  };
}
