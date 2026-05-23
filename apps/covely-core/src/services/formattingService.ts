import Big from 'big.js'
import { usePreferences } from '@/composables/usePreferences'
import { format as dateFnsFormat } from 'date-fns'

export function useFormatting() {
  const { currency, locale, dateFormat } = usePreferences()

  /**
   * Formats a monetary value (string or number) into a currency string.
   * Enforces 2 decimal places for standard fiat display.
   */
  function formatCurrency(val: string | number, currencyCode?: string) {
    if (val === null || val === undefined) return '-'
    const amount = new Big(val).toNumber()
    return new Intl.NumberFormat(locale.value, {
      style: 'currency',
      currency: currencyCode || currency.value,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount)
  }

  /**
   * Formats a date string or object based on user preference
   */
  function formatDate(date: string | Date | null | undefined) {
    if (!date) return '-'
    const d = typeof date === 'string' ? new Date(date) : date
    try {
      return dateFnsFormat(d, dateFormat.value)
    } catch (e) {
      console.error('Date formatting failed', e)
      return d.toLocaleDateString(locale.value)
    }
  }

  /**
   * Formats a number with locale-aware separators
   */
  function formatNumber(val: string | number, decimals = 2) {
    if (val === null || val === undefined) return '-'
    const amount = new Big(val).toNumber()
    return new Intl.NumberFormat(locale.value, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    }).format(amount)
  }

  return {
    formatCurrency,
    formatDate,
    formatNumber
  }
}
