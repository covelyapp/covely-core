<script setup lang="ts">
import { ref, watch, onMounted } from 'vue'
import { 
  NButton, 
  NIcon, 
  NSpace, 
  NH2, 
  NInput,
  useDialog,
  useMessage 
} from 'naive-ui'
import { 
  BackspaceOutline, 
  RefreshOutline, 
  WarningOutline,
  LaptopOutline,
  KeypadOutline,
  FingerPrint
} from '@vicons/ionicons5'
import { useAuth } from './useAuth'
import logoUrl from '@/assets/logo.png'
import { usePreferences } from '@/composables/usePreferences'

const { preferences, setPreference } = usePreferences()
const { 
  isLocked, 
  hasPinSet, 
  unlock, 
  setPin, 
  resetVault,
  checkBiometryAvailable,
  authenticateBiometric
} = useAuth()
const dialog = useDialog()
const message = useMessage()

const pin = ref('')
const confirmPin = ref('')
const isConfirming = ref(false)
const error = ref(false)
const isTextboxMode = ref(false)
const inputRef = ref<any>(null)
const biometryAvailable = ref(false)

async function performBiometricAuth() {
  const success = await authenticateBiometric()
  if (success) {
    message.success('Authenticated with TouchID')
    // Remember preference
    if (preferences.value.auth_biometric_preferred !== 'true') {
      await setPreference('auth_biometric_preferred', 'true')
    }
  }
}

async function validatePin() {
  if (pin.value.length === 6) {
    if (!hasPinSet.value) {
      if (!isConfirming.value) {
        // First entry done
        confirmPin.value = pin.value
        pin.value = ''
        isConfirming.value = true
        focusInput()
      } else {
        // Confirmation done
        if (pin.value === confirmPin.value) {
          await setPin(pin.value)
          message.success('Vault secured with PIN')
        } else {
          message.error('PINs do not match. Start again.')
          pin.value = ''
          confirmPin.value = ''
          isConfirming.value = false
          error.value = true
          focusInput()
        }
      }
    } else {
      // Unlocking
      const success = await unlock(pin.value)
      if (!success) {
        error.value = true
        pin.value = ''
        message.error('Incorrect PIN')
        focusInput()
      }
    }
  }
}

async function handleDigit(digit: number) {
  if (pin.value.length < 6) {
    pin.value += digit.toString()
    error.value = false
    await validatePin()
  }
}

function handleTextboxInput(value: string) {
  // Only allow digits
  const digits = value.replace(/\D/g, '').slice(0, 6)
  pin.value = digits
  error.value = false
  if (digits.length === 6) {
    validatePin()
  }
}

function toggleMode() {
  isTextboxMode.value = !isTextboxMode.value
  pin.value = ''
  error.value = false
  if (isTextboxMode.value) {
    focusInput()
  }
}

function focusInput() {
  setTimeout(() => {
    inputRef.value?.focus()
  }, 100)
}

function handleBackspace() {
  pin.value = pin.value.slice(0, -1)
  error.value = false
}

function handleGlobalKeydown(e: KeyboardEvent) {
  if (!isLocked.value) return
  
  // If we are in textbox mode, let the NInput handle it
  if (isTextboxMode.value) return

  // Digits 0-9
  if (/^[0-9]$/.test(e.key)) {
    handleDigit(parseInt(e.key))
    e.preventDefault()
  } else if (e.key === 'Backspace') {
    handleBackspace()
    e.preventDefault()
  } else if (e.key === 'Enter') {
    if (pin.value.length === 6) {
      validatePin()
    }
    e.preventDefault()
  }
}

function handleReset() {
  dialog.warning({
    title: 'Factory Reset Vault?',
    content: 'If you have forgotten your PIN, resetting the vault is the ONLY way to regain access. HOWEVER, this will permanently delete ALL your financial data, accounts, and transactions. This action is irreversible.',
    positiveText: 'Yes, Wipe Everything',
    negativeText: 'Cancel',
    onPositiveClick: async () => {
      message.loading('Wiping data...')
      await resetVault()
    }
  })
}

// Watch for external unlock (though usually handled here)
watch(isLocked, (val) => {
  if (!val) {
    pin.value = ''
    isConfirming.value = false
  }
})

onMounted(async () => {
  biometryAvailable.value = await checkBiometryAvailable()
  
  window.addEventListener('keydown', handleGlobalKeydown)

  // Auto-prompt if preferred
  if (
    isLocked.value && 
    hasPinSet.value && 
    biometryAvailable.value && 
    preferences.value.auth_biometric_enabled === 'true' &&
    preferences.value.auth_biometric_preferred === 'true'
  ) {
    // Delay slightly to allow transition animations to start
    setTimeout(performBiometricAuth, 500)
  }

  // Cleanup on unmount (though this rarely unmounts)
  return () => {
    window.removeEventListener('keydown', handleGlobalKeydown)
  }
})
</script>

<template>
  <Transition name="fade">
    <div v-if="isLocked" class="lock-screen">
      <div class="lock-container">
        <!-- Logo / Icon -->
        <div class="lock-header">
          <div class="logo-wrapper">
            <img :src="logoUrl" class="logo-img" alt="Covely Logo" />
          </div>
          <NH2 class="lock-title">
            {{ !hasPinSet ? (isConfirming ? 'Confirm your PIN' : 'Create your PIN') : 'Vault Locked' }}
          </NH2>
          <div class="lock-subtitle">
            {{ !hasPinSet ? 'Set a 6-digit PIN to protect your data' : 'Enter your 6-digit PIN to continue' }}
          </div>
          <div v-if="!hasPinSet" class="non-recoverable-warning">
            <NIcon size="14"><WarningOutline /></NIcon>
            <span>This PIN cannot be recovered if forgotten.</span>
          </div>
        </div>

        <!-- PIN Dots (Hidden in Textbox Mode or always visible?) -->
        <div v-if="!isTextboxMode" class="pin-display" :class="{ 'shake': error }">
          <div 
            v-for="i in 6" 
            :key="i" 
            class="pin-dot" 
            :class="{ 'filled': pin.length >= i }"
          ></div>
        </div>

        <!-- Textbox Mode -->
        <div v-if="isTextboxMode" class="textbox-entry" :class="{ 'shake': error }">
          <NInput
            ref="inputRef"
            v-model:value="pin"
            type="password"
            show-password-on="mousedown"
            placeholder="Enter 6-digit PIN"
            :maxlength="6"
            size="large"
            class="pin-input"
            @input="handleTextboxInput"
            @keyup.enter="validatePin"
          />
        </div>

        <!-- Numpad -->
        <div v-if="!isTextboxMode" class="numpad">
          <div 
            v-for="n in 9" 
            :key="n" 
            class="num-btn" 
            @click="handleDigit(n)"
          >
            {{ n }}
          </div>
          <div class="num-btn empty"></div>
          <div class="num-btn" @click="handleDigit(0)">0</div>
          <div class="num-btn backspace" @click="handleBackspace">
            <NIcon size="24"><BackspaceOutline /></NIcon>
          </div>
        </div>

        <!-- Footer -->
        <div class="lock-footer">
          <NSpace vertical align="center" :size="16">
            <NButton 
              quaternary 
              size="small"
              class="mode-toggle-btn"
              @click="toggleMode"
            >
              <template #icon>
                <NIcon><component :is="isTextboxMode ? KeypadOutline : LaptopOutline" /></NIcon>
              </template>
              {{ isTextboxMode ? 'Use Numpad' : 'Use Keyboard' }}
            </NButton>

            <NButton 
              v-if="hasPinSet && biometryAvailable && preferences.auth_biometric_enabled === 'true'"
              quaternary 
              size="small"
              class="biometric-btn"
              @click="performBiometricAuth"
            >
              <template #icon>
                <NIcon><FingerPrint /></NIcon>
              </template>
              Use TouchID
            </NButton>

            <NButton 
              v-if="hasPinSet" 
              text 
              class="reset-btn"
              @click="handleReset"
            >
            <template #icon>
              <NIcon><RefreshOutline /></NIcon>
            </template>
            Forgotten PIN? Reset Vault
            </NButton>
          </NSpace>
        </div>
      </div>
    </div>
  </Transition>
</template>

<style scoped>
.lock-screen {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 10000;
  background: rgba(255, 255, 255, 0.9);
  backdrop-filter: blur(20px) saturate(180%);
  -webkit-backdrop-filter: blur(20px) saturate(180%);
  display: flex;
  justify-content: center;
  align-items: center;
  transition: all 0.5s ease;
}

:deep(.n-config-provider) .lock-screen {
  /* Dark mode background handled by parent class in App.vue usually, 
     but we can use isDark if needed. For now, let's keep it translucent. */
}

/* Dark mode override via global class */
@media (prefers-color-scheme: dark) {
  .lock-screen {
    background: rgba(14, 14, 18, 0.97);
  }
}

.lock-container {
  width: 100%;
  max-width: 320px;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.lock-header {
  text-align: center;
  margin-bottom: 40px;
}

.logo-wrapper {
  margin-bottom: 16px;
  display: flex;
  justify-content: center;
}

.logo-img {
  width: 72px;
  height: 72px;
  object-fit: contain;
  border-radius: 18px;
  filter: drop-shadow(0 8px 16px rgba(16, 185, 129, 0.2));
}

.lock-title {
  margin: 0;
  font-weight: 800;
  font-size: 26px;
  color: #111827;
}

.lock-subtitle {
  font-size: 15px;
  font-weight: 500;
  color: #374151;
  margin-top: 8px;
}

@media (prefers-color-scheme: dark) {
  .lock-title {
    color: #ffffff;
  }
  .lock-subtitle {
    color: #d1d5db;
  }
}

.non-recoverable-warning {
  margin-top: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  color: #f87171;
  font-size: 12px;
  font-weight: 500;
  background: rgba(248, 113, 113, 0.1);
  padding: 6px 12px;
  border-radius: 8px;
}

.pin-display {
  display: flex;
  gap: 16px;
  margin-bottom: 48px;
}

.pin-dot {
  width: 14px;
  height: 14px;
  border: 2px solid #10b981;
  border-radius: 50%;
  transition: all 0.2s cubic-bezier(0.175, 0.885, 0.32, 1.275);
}

.pin-dot.filled {
  background: #10b981;
  transform: scale(1.2);
}

.textbox-entry {
  width: 100%;
  margin-bottom: 48px;
}

.pin-input {
  text-align: center;
}

:deep(.pin-input .n-input__input-el) {
  text-align: center;
  font-size: 24px;
  letter-spacing: 0.5em;
  font-weight: 700;
}

.numpad {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 20px;
  width: 100%;
}

.num-btn {
  width: 72px;
  height: 72px;
  border-radius: 50%;
  background: rgba(0, 0, 0, 0.05);
  border: 1px solid rgba(0, 0, 0, 0.1);
  display: flex;
  justify-content: center;
  align-items: center;
  font-size: 28px;
  font-weight: 600;
  color: #111827;
  cursor: pointer;
  transition: all 0.2s;
  user-select: none;
}

@media (prefers-color-scheme: dark) {
  .num-btn {
    background: rgba(255, 255, 255, 0.1);
    border: 1px solid rgba(255, 255, 255, 0.15);
    color: #ffffff;
  }
}

.num-btn:hover {
  background: rgba(16, 185, 129, 0.1);
  border-color: rgba(16, 185, 129, 0.4);
  transform: scale(1.05);
}

.num-btn:active {
  transform: scale(0.95);
}

.num-btn.empty {
  background: transparent;
  border: none;
  cursor: default;
}

.num-btn.empty:hover {
  transform: none;
}

.num-btn.backspace {
  background: transparent;
  border: none;
  font-size: 20px;
}

.lock-footer {
  margin-top: 48px;
  width: 100%;
  display: flex;
  justify-content: center;
}

.reset-btn {
  color: #707590;
  font-size: 13px;
  font-weight: 500;
}

.reset-btn:hover {
  color: #d03050;
}

.biometric-btn {
  color: #10b981;
  font-weight: 500;
}

.biometric-btn:hover {
  background: rgba(16, 185, 129, 0.1) !important;
}

/* Animations */
.shake {
  animation: shake 0.4s cubic-bezier(.36,.07,.19,.97) both;
}

@keyframes shake {
  10%, 90% { transform: translate3d(-1px, 0, 0); }
  20%, 80% { transform: translate3d(2px, 0, 0); }
  30%, 50%, 70% { transform: translate3d(-4px, 0, 0); }
  40%, 60% { transform: translate3d(4px, 0, 0); }
}

.fade-enter-active, .fade-leave-active {
  transition: opacity 0.5s ease, transform 0.5s ease;
}

.fade-enter-from, .fade-leave-to {
  opacity: 0;
  transform: scale(1.05);
}
</style>
