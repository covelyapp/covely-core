<script setup lang="ts">
import { NTag } from 'naive-ui'
import { useSubscription } from '@/services/subscriptionService'

const { isFree } = useSubscription()
</script>

<template>
  <NTag 
    v-if="isFree" 
    size="tiny" 
    type="warning" 
    round 
    ghost 
    style="margin-left: 6px; font-weight: bold; font-size: 10px; padding: 0 4px; vertical-align: middle;"
  >
    PRO
  </NTag>
</template>
