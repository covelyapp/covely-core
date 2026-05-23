<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import {
  NForm,
  NFormItem,
  NInputNumber,
  NDatePicker,
  NButton,
  NSpace,
  type FormInst
} from 'naive-ui'

defineProps<{
  securityId: string
  securityName: string
}>()

const emit = defineEmits<{
  submit: [price: string, date: string]
  cancel: []
}>()

const {} = useI18n()
const formRef = ref<FormInst | null>(null)
const formValue = ref({
  price_dollars: 0,
  as_of_date: Date.now()
})

async function handleSubmit() {
  const dateStr = new Date(formValue.value.as_of_date).toISOString().split('T')[0]
  const price = (formValue.value.price_dollars ?? 0).toFixed(4)
  emit('submit', price, dateStr)
}
</script>

<template>
  <div class="price-form">
    <div style="margin-bottom: 16px">
      {{ $t('wealth.securities.price_form.updating_for') }} <strong>{{ securityName }}</strong>
    </div>
    <NForm ref="formRef" :model="formValue" label-placement="top">
      <NFormItem :label="$t('wealth.securities.price_form.price')" required>
        <NInputNumber 
          v-model:value="formValue.price_dollars" 
          :precision="4" 
          placeholder="0.00" 
          style="width: 100%"
        />
      </NFormItem>
      <NFormItem :label="$t('wealth.securities.price_form.as_of_date')" required>
        <NDatePicker v-model:value="formValue.as_of_date" type="date" style="width: 100%" />
      </NFormItem>

      <NSpace justify="end">
        <NButton @click="$emit('cancel')">{{ $t('wealth.securities.price_form.cancel') }}</NButton>
        <NButton type="primary" @click="handleSubmit">{{ $t('wealth.securities.price_form.update_btn') }}</NButton>
      </NSpace>
    </NForm>
  </div>
</template>
