import { describe, it, expect, vi, beforeEach } from 'vitest'
import { useFormatting } from './formattingService'
import { usePreferences } from '@/composables/usePreferences'
import { ref } from 'vue'

// Mock usePreferences
vi.mock('@/composables/usePreferences', () => ({
  usePreferences: vi.fn()
}))

describe('formattingService', () => {
  const mockPrefs = {
    currency: ref('AUD'),
    locale: ref('en-AU'),
    dateFormat: ref('dd/MM/yyyy')
  }

  beforeEach(() => {
    vi.clearAllMocks()
    ;(usePreferences as any).mockReturnValue(mockPrefs)
  })

  it('formats currency correctly for AUD', () => {
    const { formatCurrency } = useFormatting()
    const result = formatCurrency(1234.56).replace(/\u00a0/g, ' ')
    // Account for environment differences (e.g. '$' vs 'AUD')
    expect(result).toMatch(/(\$|AUD)\s*1,234.56/)
  })

  it('formats currency correctly for USD', () => {
    mockPrefs.currency.value = 'USD'
    const { formatCurrency } = useFormatting()
    const result = formatCurrency(1234.56).replace(/\u00a0/g, ' ')
    expect(result).toMatch(/(\$|USD)\s*1,234.56/)
  })

  it('formats currency correctly for EUR (Germany locale)', () => {
    mockPrefs.currency.value = 'EUR'
    mockPrefs.locale.value = 'de-DE'
    const { formatCurrency } = useFormatting()
    // German format uses dots for thousands and comma for decimals: 1.234,56 €
    const result = formatCurrency(1234.56).replace(/\u00a0/g, ' ')
    expect(result).toContain('1.234,56')
    expect(result).toContain('€')
  })

  it('formats date according to user pattern', () => {
    const { formatDate } = useFormatting()
    const testDate = new Date('2024-12-25')
    
    mockPrefs.dateFormat.value = 'dd/MM/yyyy'
    expect(formatDate(testDate)).toBe('25/12/2024')

    mockPrefs.dateFormat.value = 'yyyy-MM-dd'
    expect(formatDate(testDate)).toBe('2024-12-25')
  })

  it('handles null/undefined dates gracefully', () => {
    const { formatDate } = useFormatting()
    expect(formatDate(null)).toBe('-')
    expect(formatDate(undefined)).toBe('-')
  })

  it('formats numbers with locale-aware separators', () => {
    const { formatNumber } = useFormatting()
    
    mockPrefs.locale.value = 'en-AU'
    expect(formatNumber(1234.56)).toBe('1,234.56')

    mockPrefs.locale.value = 'de-DE'
    expect(formatNumber(1234.56)).toBe('1.234,56')
  })
})
