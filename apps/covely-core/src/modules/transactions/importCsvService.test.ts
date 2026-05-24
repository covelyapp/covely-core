import { describe, it, expect, vi } from 'vitest'
import { parseAmountToString, parseAndPreviewCsv } from './importCsvService'

const transactionsRepoMock = {
  getHashesByAccount: vi.fn().mockResolvedValue(new Set()),
  getPotentialDuplicates: vi.fn().mockResolvedValue([]),
}
const automationRulesRepoMock = {
  list: vi.fn().mockResolvedValue([]),
}
const accountsRepoMock = {
  getById: vi.fn().mockResolvedValue({ id: 'acc-1', type: 'checking', currency_code: 'AUD' }),
}

vi.mock('./transactionsRepo', () => ({
  createTransactionsRepo: () => transactionsRepoMock,
}))
vi.mock('@/modules/automation/automationRulesRepo', () => ({
  createAutomationRulesRepo: () => automationRulesRepoMock,
}))
vi.mock('@/modules/accounts/accountsRepo', () => ({
  createAccountsRepo: () => accountsRepoMock,
}))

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
      expect(parseAmountToString('1.234,56')).toBe('1234.5600')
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

  describe('parseAndPreviewCsv', () => {
    it('should detect Opening Balance and flag it accordingly instead of standard transaction', async () => {
      const rawCsvText = `Date,Amount,Description\n18/07/2025,0.00,Opening Balance\n`
      const result = await parseAndPreviewCsv({
        accountId: 'acc-1',
        fileName: 'bank.csv',
        rawCsvText,
        hasHeaderRow: true,
        delimiter: ',',
        dateFormat: 'DD/MM/YYYY',
        amountSignConvention: 'single-signed',
        skipDuplicates: true,
        skipFuzzyDuplicates: false,
        mapping: {
          dateColumn: 'Date',
          amountColumn: 'Amount',
          descriptionColumn: 'Description',
        },
      })

      expect(result.totalCount).toBe(1)
      expect(result.validCount).toBe(1)
      
      const row = result.parsedRows[0]
      expect(row.isValid).toBe(true)
      expect(row.isOpeningBalance).toBe(true)
      expect(row.mappedOpeningBalance?.date).toBe('2025-07-18')
      expect(row.mappedOpeningBalance?.amount).toBe('0.0000')
      expect(row.mapped).toBeUndefined()
    })
  })
})
