<script setup lang="ts">
import { useSubscription } from '@/services/subscriptionService'
import { useNavigation } from '@/composables/useNavigation'
import { NButton, NIcon } from 'naive-ui'
import { LockClosedOutline } from '@vicons/ionicons5'

defineProps<{
  title?: string
  message?: string
}>()

const { isPro } = useSubscription()
const { setActiveTab } = useNavigation()

const handleUpgrade = () => {
  setActiveTab('settings', 'subscription')
}
</script>

<template>
  <div class="feature-gate-container">
    <div :class="{ 'is-locked': !isPro }">
      <slot />
    </div>

    <!-- Overlay for locked state -->
    <div v-if="!isPro" class="locked-overlay">
      <div class="lock-content">
        <NIcon size="32" color="#8c8fa8">
          <LockClosedOutline />
        </NIcon>
        <h3 class="lock-title">{{ title || 'Pro Feature' }}</h3>
        <p class="lock-message">
          {{ message || 'Unlock deeper insights and advanced tools with a Pro subscription.' }}
        </p>
        <NButton type="primary" size="small" @click="handleUpgrade">
          Upgrade to Pro
        </NButton>
      </div>
    </div>
  </div>
</template>

<style scoped>
.feature-gate-container {
  position: relative;
  overflow: hidden;
  border-radius: inherit;
}

.is-locked {
  filter: blur(8px);
  pointer-events: none;
  user-select: none;
  opacity: 0.6;
}

.locked-overlay {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.4);
  z-index: 10;
  padding: 20px;
}

.lock-content {
  text-align: center;
  background: white;
  padding: 24px;
  border-radius: 16px;
  box-shadow: 0 10px 30px rgba(0, 0, 0, 0.1);
  max-width: 280px;
  border: 1px solid #efeff5;
}

.lock-title {
  margin: 12px 0 8px;
  font-size: 1.1rem;
  font-weight: 700;
  color: #1a1a2e;
}

.lock-message {
  font-size: 0.85rem;
  color: #666e85;
  margin-bottom: 16px;
  line-height: 1.5;
}
</style>
