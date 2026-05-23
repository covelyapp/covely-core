<script setup lang="ts">
import { NButton, NIcon } from 'naive-ui'
import { LockClosedOutline, RocketOutline } from '@vicons/ionicons5'
import { useSubscription } from '@/services/subscriptionService'
import { useNavigation } from '@/composables/useNavigation'

defineProps<{
  title: string
  description: string
}>()

const {} = useSubscription()
const { setActiveTab } = useNavigation()

const handleUpgrade = () => {
  setActiveTab('settings', 'subscription')
}
</script>

<template>
  <div class="pro-gate-wrapper">
    <div class="blur-overlay">
      <slot></slot>
    </div>
    
    <div class="lock-overlay">
      <div class="lock-card">
        <div class="lock-icon-bg">
          <NIcon size="48" color="#6366f1">
            <LockClosedOutline />
          </NIcon>
        </div>
        
        <h2 class="lock-title">{{ title }}</h2>
        <p class="lock-message">{{ description }}</p>
        
        <div class="features-list">
          <div class="feature-item">
            <NIcon size="16" color="#10b981"><RocketOutline /></NIcon>
            <span>{{ $t('reports.pro_gate.feature_visual') }}</span>
          </div>
          <div class="feature-item">
            <NIcon size="16" color="#10b981"><RocketOutline /></NIcon>
            <span>{{ $t('reports.pro_gate.feature_unlimited') }}</span>
          </div>
        </div>
        
        <NButton 
          type="primary" 
          size="large" 
          block 
          round
          class="upgrade-btn"
          @click="handleUpgrade"
        >
          {{ $t('reports.pro_gate.upgrade_btn') }}
        </NButton>
        <div class="trial-note">{{ $t('reports.pro_gate.premium_note') }}</div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.pro-gate-wrapper {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  border-radius: 16px;
  background: white;
}

.blur-overlay {
  width: 100%;
  height: 100%;
  filter: blur(12px) grayscale(0.5);
  opacity: 0.4;
  pointer-events: none;
  user-select: none;
}

.lock-overlay {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 10;
  padding: 20px;
}

.lock-card {
  max-width: 420px;
  width: 100%;
  background: rgba(255, 255, 255, 0.85);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border: 1px solid rgba(255, 255, 255, 0.4);
  border-radius: 24px;
  padding: 40px 32px;
  text-align: center;
  box-shadow: 
    0 20px 25px -5px rgba(0, 0, 0, 0.1),
    0 10px 10px -5px rgba(0, 0, 0, 0.04),
    0 0 0 1px rgba(0, 0, 0, 0.05);
}

.lock-icon-bg {
  width: 80px;
  height: 80px;
  background: rgba(99, 102, 241, 0.1);
  border-radius: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  margin: 0 auto 24px;
}

.lock-title {
  font-size: 1.5rem;
  font-weight: 800;
  color: #1a1a2e;
  margin: 0 0 12px;
  letter-spacing: -0.02em;
}

.lock-message {
  font-size: 0.95rem;
  color: #64748b;
  line-height: 1.6;
  margin: 0 0 24px;
}

.features-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-bottom: 32px;
}

.feature-item {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  font-size: 0.85rem;
  font-weight: 600;
  color: #1e293b;
}

.upgrade-btn {
  font-weight: 700;
  height: 48px;
  background: linear-gradient(135deg, #6366f1 0%, #a855f7 100%);
  border: none;
  box-shadow: 0 4px 12px rgba(99, 102, 241, 0.3);
}

.upgrade-btn:hover {
  transform: translateY(-1px);
  box-shadow: 0 6px 16px rgba(99, 102, 241, 0.4);
}

.trial-note {
  font-size: 0.75rem;
  color: #94a3b8;
  margin-top: 16px;
}

/* Dark mode overrides if needed */
:global(.v-theme--dark) .lock-card {
  background: rgba(30, 30, 35, 0.85);
  border-color: rgba(255, 255, 255, 0.1);
}

:global(.v-theme--dark) .lock-title {
  color: #ffffff;
}

:global(.v-theme--dark) .lock-message {
  color: #94a3b8;
}

:global(.v-theme--dark) .feature-item {
  color: #e2e8f0;
}
</style>
