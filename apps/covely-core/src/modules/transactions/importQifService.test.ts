import { describe, it, expect, vi } from 'vitest'
import { parseAndPreviewQif } from './importQifService'

const transactionsRepoMock = {
  getHashesByAccount: vi.fn().mockResolvedValue(new Set()),
  getPotentialDuplicates: vi.fn().mockResolvedValue([]),
}

const automationRulesRepoMock = {
  list: vi.fn().mockResolvedValue([]),
}

const accountsRepoMock = {
  getById: vi.fn().mockResolvedValue({ id: 'acc-1', type: 'investment' }),
}

const categoriesRepoMock = {
  list: vi.fn().mockResolvedValue([]),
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

vi.mock('@/modules/categories/categoriesRepo', () => ({
  createCategoriesRepo: () => categoriesRepoMock,
}))

describe('importQifService', () => {
  it('should parse investment QIF without Payee (P) field by falling back to Security (Y) field', async () => {
    const rawQifText = `!Type:Invst
D23/03'2021
T100.00
NBuy
YVanguard FTSE UK All Share Index
I207.769988
Q0.4813
^
D12/04'2021
T99.73
NBuy
YRollsRoyce
I1.105617
Q79
O12.39
^
D01/03'2023
T0.00
NShrsOut
YTUI
I
Q13
^
`
    const result = await parseAndPreviewQif({
      accountId: 'acc-1',
      fileName: 'investments.qif',
      rawQifText,
      dateFormat: 'DD/MM/YYYY',
      skipDuplicates: true,
      skipFuzzyDuplicates: false,
    })

    expect(result.totalCount).toBe(3)
    expect(result.validCount).toBe(3)
    expect(result.invalidCount).toBe(0)

    const row1 = result.parsedRows[0]
    expect(row1.isValid).toBe(true)
    expect(row1.isInvestment).toBe(true)
    expect(row1.mappedInvestment?.security_name).toBe('Vanguard FTSE UK All Share Index')
    expect(row1.mappedInvestment?.occurred_on).toBe('2021-03-23')
    expect(row1.mappedInvestment?.amount).toBe('100.0000')
    expect(row1.mappedInvestment?.units).toBe(0.4813)
    expect(row1.mappedInvestment?.price).toBe('207.7700')
    expect(row1.mappedInvestment?.type).toBe('buy')

    const row2 = result.parsedRows[1]
    expect(row2.isValid).toBe(true)
    expect(row2.isInvestment).toBe(true)
    expect(row2.mappedInvestment?.security_name).toBe('RollsRoyce')
    expect(row2.mappedInvestment?.commission).toBe('12.3900')
    expect(row2.mappedInvestment?.units).toBe(79)
    expect(row2.mappedInvestment?.price).toBe('1.1056')

    const row3 = result.parsedRows[2]
    expect(row3.isValid).toBe(true)
    expect(row3.isInvestment).toBe(true)
    expect(row3.mappedInvestment?.security_name).toBe('TUI')
    expect(row3.mappedInvestment?.type).toBe('sell')
    expect(row3.mappedInvestment?.units).toBe(13)
  })

  it('should detect transfer transactions in QIF when L field has square brackets', async () => {
    const rawQifText = `!Type:Bank
D15/02'2026
T-500.00
PCovely Transfer
L[Checking Account]
^
`
    const result = await parseAndPreviewQif({
      accountId: 'acc-1',
      fileName: 'bank.qif',
      rawQifText,
      dateFormat: 'DD/MM/YYYY',
      skipDuplicates: true,
      skipFuzzyDuplicates: false,
    })

    expect(result.totalCount).toBe(1)
    expect(result.validCount).toBe(1)
    
    const row = result.parsedRows[0]
    expect(row.isValid).toBe(true)
    expect(row.mapped?.type).toBe('transfer')
    expect(row.mapped?.category_id).toBeNull()
  })

  it('should detect Opening Balance and flag it accordingly instead of standard transaction', async () => {
    const rawQifText = `!Type:Bank
D18/07'2025
T0.00
CX
POpening Balance
L[T Zopa]
^
`
    const result = await parseAndPreviewQif({
      accountId: 'acc-1',
      fileName: 'bank.qif',
      rawQifText,
      dateFormat: 'DD/MM/YYYY',
      skipDuplicates: true,
      skipFuzzyDuplicates: false,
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
