import { reactive } from 'vue'
import type { SpendingReport } from '@/services/spendingReportService'

const thisYear = new Date().getFullYear()

export const spendingReportState = reactive({
  fromTs: new Date(`${thisYear}-01-01`).getTime() as number | null,
  toTs: Date.now() as number | null,
  accountId: undefined as string | undefined,
  report: null as SpendingReport | null,
})
