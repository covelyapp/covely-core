import { describe, it, expect } from 'vitest'
import { parseAmountToString } from './importCsvService'

describe('importCsvService', () => {
  describe('parseAmountToString', () => {
    it('should parse simple numbers', () => {
      expect(parseAmountToString('123.45')).toBe('123.4500')
      expect(parseAmountToString('1000')).toBe('1000.0000')
    })

    it('should handle negative numbers', () => {
      expect(parseAmountToString('-123.45')).toBe('-123.4500')
    })

    it('should handle parentheses for negatives', () => {
      expect(parseAmountToString('(123.45)')).toBe('-123.4500')
      expect(parseAmountToString('(1000)')).toBe('-1000.0000')
    })

    it('should remove currency symbols and commas (US/AU)', () => {
      expect(parseAmountToString('$1,234.56')).toBe('1234.5600')
      expect(parseAmountToString('-$1,234.56')).toBe('-1234.5600')
    })

    it('should handle European decimal separators (heuristic)', () => {
      // 1.234,56 -> 1234.56
      expect(parseAmountToString('1.234,56')).toBe('1234.5600')
      // 1234,56 -> 1234.56
      expect(parseAmountToString('1234,56')).toBe('1234.5600')
    })

    it('should handle spaces', () => {
      expect(parseAmountToString(' 1 234.56 ')).toBe('1234.5600')
    })

    it('should return null for invalid strings', () => {
      expect(parseAmountToString('')).toBeNull()
      expect(parseAmountToString('abc')).toBeNull()
      expect(parseAmountToString('---')).toBeNull()
    })
  })
})
