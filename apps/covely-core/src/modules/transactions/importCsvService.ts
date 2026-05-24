import Papa from 'papaparse'
import { v4 as uuidv4 } from 'uuid'
import { createTransactionsRepo, type Transaction, type TransactionType } from './transactionsRepo'
import { createImportBatchesRepo } from './importBatchesRepo'
import { createInvestmentTransactionsRepo, type InvestmentTransactionType, type CreateInvestmentTransactionInput } from '@/modules/wealth/investmentTransactionsRepo'
import { createSecuritiesRepo } from '@/modules/wealth/securitiesRepo'
import { createAccountsRepo } from '@/modules/accounts/accountsRepo'
import { createAutomationRulesRepo } from '@/modules/automation/automationRulesRepo'
import { applyRules } from '@/services/rulesEngineService'
import Big from 'big.js'

export type AmountSignConvention = 'single-signed' | 'debit-credit-columns' | 'separate-in-out'

export interface CsvMapping {
  dateColumn: string
  amountColumn?: string // for single-signed
  debitColumn?: string // for debit-credit or separate-in-out
  creditColumn?: string // for debit-credit or separate-in-out
  descriptionColumn: string
  merchantColumn?: string
  categoryColumn?: string
  notesColumn?: string
  externalRefColumn?: string
}

export interface ParseCsvOptions {
  accountId: string
  fileName: string
  rawCsvText: string
  mapping: CsvMapping
  hasHeaderRow: boolean
  delimiter: string
  dateFormat: string // YYYY-MM-DD, DD/MM/YYYY, MM/DD/YYYY
  amountSignConvention: AmountSignConvention
  skipDuplicates: boolean
  skipFuzzyDuplicates: boolean // new
}

export interface MappedInvestment {
  id?: string
  account_id: string
  security_name: string
  type: InvestmentTransactionType
  occurred_on: string
  units: number
  price: string | null
  amount: string
  commission: string
  notes: string | null
  hash: string
}

export interface ParsedCsvRow {
  raw: Record<string, any>
  mapped?: Partial<Transaction> & { category_name?: string | null }
  mappedInvestment?: MappedInvestment
  isOpeningBalance?: boolean
  mappedOpeningBalance?: { date: string, amount: string }
  isInvestment?: boolean
  isValid: boolean
  errors: string[]
  isDuplicate: boolean
  isDuplicateFuzzy: boolean
  hash?: string
}

export interface PreviewCsvResult {
  parsedRows: ParsedCsvRow[]
  totalCount: number
  validCount: number
  invalidCount: number
  duplicateCount: number
  fuzzyDuplicateCount: number
  metadata?: Record<string, any>
}

export interface CommitImportResult {
  importBatchId: string
  importedCount: number
  skippedDuplicateCount: number
  invalidRowCount: number
  updatedBalance: string
}

const MONTH_MAP: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12
}

function parseCustomDate(dateStr: string, format: string): string | null {
  if (!dateStr) return null
  dateStr = dateStr.trim()
  
  // Split by common separators: slash, dash, dot, space, 'T'
  const parts = dateStr.split(/[\/\-\.\sT]+/)
  if (parts.length < 3) return null

  // Helper to validate and format
  const tryFormat = (y: number, m: number | string, d: number) => {
    const monthNum = typeof m === 'string' ? MONTH_MAP[m.toLowerCase().substring(0, 3)] : m
    if (isNaN(y) || !monthNum || isNaN(d)) return null
    if (y < 100) {
      y += y < 50 ? 2000 : 1900 // Heuristic for 2-digit years
    }
    if (monthNum < 1 || monthNum > 12) return null
    if (d < 1 || d > 31) return null
    return `${y}-${String(monthNum).padStart(2, '0')}-${String(d).padStart(2, '0')}`
  }

  // 1. Try user-specified format first
  let res: string | null = null
  if (format === 'YYYY-MM-DD') {
    res = tryFormat(parseInt(parts[0], 10), parseInt(parts[1], 10), parseInt(parts[2], 10))
  } else if (format === 'DD/MM/YYYY') {
    res = tryFormat(parseInt(parts[2], 10), parseInt(parts[1], 10), parseInt(parts[0], 10))
  } else if (format === 'MM/DD/YYYY') {
    res = tryFormat(parseInt(parts[2], 10), parseInt(parts[0], 10), parseInt(parts[1], 10))
  } else if (format === 'DD MMM YY') {
    // Expected: [10, Apr, 26]
    res = tryFormat(parseInt(parts[2], 10), parts[1], parseInt(parts[0], 10))
  }

  if (res) return res

  // 2. Fallbacks
  // Try DD MMM YY
  res = tryFormat(parseInt(parts[2], 10), parts[1], parseInt(parts[0], 10))
  if (res) return res

  // Try DD/MM/YYYY
  res = tryFormat(parseInt(parts[2], 10), parseInt(parts[1], 10), parseInt(parts[0], 10))
  if (res) return res

  // Try YYYY-MM-DD
  res = tryFormat(parseInt(parts[0], 10), parseInt(parts[1], 10), parseInt(parts[2], 10))
  if (res) return res

  // Try MM/DD/YYYY
  res = tryFormat(parseInt(parts[2], 10), parseInt(parts[0], 10), parseInt(parts[1], 10))
  return res
}

export function parseAmountToString(amountStr: string | undefined): string | null {
  if (!amountStr) return null
  let s = amountStr.trim()
  
  // Handle (100.00) format for negatives
  if (s.startsWith('(') && s.endsWith(')')) {
    s = '-' + s.substring(1, s.length - 1)
  }

  // Remove currency symbols and spaces
  s = s.replace(/[^0-9.,-]/g, '')
  
  if (!s) return null

  // Locale heuristic: if there's both a comma and a dot, 
  // assume the last one is the decimal separator.
  // If there's only one, and it's followed by exactly 2 digits at the end, 
  // it might be a decimal separator.
  const hasComma = s.includes(',')
  const hasDot = s.includes('.')

  if (hasComma && hasDot) {
    const commaIndex = s.lastIndexOf(',')
    const dotIndex = s.lastIndexOf('.')
    if (commaIndex > dotIndex) {
      // Comma is decimal: 1.234,56 -> 1234.56
      s = s.replace(/\./g, '').replace(',', '.')
    } else {
      // Dot is decimal: 1,234.56 -> 1234.56
      s = s.replace(/,/g, '')
    }
  } else if (hasComma) {
    // Only comma: 1234,56 or 1,234
    // If it looks like a decimal separator (e.g. ,XX at the end)
    if (s.match(/,\d{2}$/)) {
      s = s.replace(',', '.')
    } else {
      s = s.replace(',', '')
    }
  } else if (hasDot) {
    // Only dot: 1234.56 or 1.234
    // Check if it's a thousand separator: 1.234
    if (s.match(/\.\d{3}$/) && !s.match(/\.\d{2}$/)) {
       // Heuristic: 1.234 -> 1234, but 1.23 -> 1.23
       // This is risky but common in some European CSVs
       // However, we'll stick to simple dot = decimal for now unless ambiguous
    }
  }

  const parsed = parseFloat(s)
  if (isNaN(parsed)) return null
  return parsed.toFixed(4)
}

export async function parseAndPreviewCsv(options: ParseCsvOptions): Promise<PreviewCsvResult> {
  const transactionsRepo = createTransactionsRepo()
  const rulesRepo = createAutomationRulesRepo()

  const accountsRepo = createAccountsRepo()
  const [existingHashes, rules, account] = await Promise.all([
    transactionsRepo.getHashesByAccount(options.accountId),
    rulesRepo.list(),
    accountsRepo.getById(options.accountId)
  ])

  if (!account) throw new Error('Account not found')

  // Strip BOM to avoid header mapping issues
  const cleanCsvText = options.rawCsvText.trim().replace(/^\uFEFF/g, '')

  // Parse CSV
  const parseResult = Papa.parse<Record<string, string> | string[]>(cleanCsvText, {
    header: options.hasHeaderRow,
    delimiter: options.delimiter,
    skipEmptyLines: true,
  })

  const rows = parseResult.data
  const parsedRows: ParsedCsvRow[] = []
  let validCount = 0
  let invalidCount = 0
  let duplicateCount = 0
  let fuzzyDuplicateCount = 0

  for (let i = 0; i < rows.length; i++) {
    const rawRow = rows[i]
    if (!rawRow) continue

    // Convert row to dictionary format if header is disabled
    let rowDict: Record<string, string> = {}
    if (options.hasHeaderRow) {
      rowDict = rawRow as Record<string, string>
    } else {
      const arr = rawRow as string[]
      for (let j = 0; j < arr.length; j++) {
        rowDict[`Column ${j + 1}`] = arr[j]
      }
    }

    const resultRow: ParsedCsvRow = {
      raw: rowDict,
      isValid: false,
      errors: [],
      isDuplicate: false,
      isDuplicateFuzzy: false,
    }

    const { mapping } = options

    // 1. Date
    const rawDate = rowDict[mapping.dateColumn]
    const occurred_on = parseCustomDate(rawDate, options.dateFormat)
    if (!occurred_on) {
      resultRow.errors.push('Invalid or missing Date')
    }

    // 2. Amount
    let amount: string | null = null
    if (options.amountSignConvention === 'single-signed') {
      amount = parseAmountToString(rowDict[mapping.amountColumn || ''])
    } else {
      // debit-credit-columns or separate-in-out
      const rawDebit = rowDict[mapping.debitColumn || '']
      const rawCredit = rowDict[mapping.creditColumn || '']
      
      const debitStr = parseAmountToString(rawDebit)
      const creditStr = parseAmountToString(rawCredit)
      
      if (!debitStr && !creditStr) {
        amount = null // Both empty = invalid row
      } else {
        const debitVal = new Big(debitStr || '0').abs()
        const creditVal = new Big(creditStr || '0').abs()
        amount = creditVal.minus(debitVal).toFixed(4)
      }
    }

    if (amount === null || isNaN(Number(amount))) {
      resultRow.errors.push('Invalid or missing Amount')
    }

    // 3. Description
    const description = (rowDict[mapping.descriptionColumn] || '').trim() || null
    if (!description) {
      resultRow.errors.push('Missing Description')
    }

    if (resultRow.errors.length === 0 && occurred_on && amount !== null && description) {
      resultRow.isValid = true

      if (description.toLowerCase() === 'opening balance') {
        resultRow.isOpeningBalance = true
        resultRow.mappedOpeningBalance = { date: occurred_on, amount }
        resultRow.hash = `${options.accountId}|${occurred_on}|${amount}|OPENING_BALANCE`
        validCount++
        parsedRows.push(resultRow)
        continue
      }
      
      let type: TransactionType = new Big(amount).gte(0) ? 'income' : 'expense'
      if (account.type === 'loan' && type === 'income') {
        type = 'loan_payment'
      }

      // Base merchant from mapped column
      let merchant_name = (mapping.merchantColumn ? rowDict[mapping.merchantColumn] : null)?.trim() || null

      // Apply Rules Engine
      const ruleMatches = applyRules(rules, { description, merchant_name, amount, type })
      const finalCategoryId = ruleMatches.categoryId
      if (ruleMatches.merchantName) {
        merchant_name = ruleMatches.merchantName
      }

      // Generate Hash: accountId|occurred_on|amount|description
      const hash = `${options.accountId}|${occurred_on}|${amount}|${description}`
      resultRow.hash = hash

      let isDuplicateProcessed = false

      if (options.skipDuplicates && existingHashes.has(hash)) {
        resultRow.isDuplicate = true
        duplicateCount++
        isDuplicateProcessed = true
      } 
      
      if (!isDuplicateProcessed && options.skipFuzzyDuplicates) {
        // Fuzzy duplicate check: 
        // We look for transactions with same amount within +/- 1 day
        // This is still a bit expensive if done row by row, 
        // but getPotentialDuplicates is optimized in the repo
        const potentialDupes = await transactionsRepo.getPotentialDuplicates(options.accountId, occurred_on, amount)
        const descLower = description.toLowerCase()
        
        for (const d of potentialDupes) {
          const dLower = (d.description ?? '').toLowerCase()
          const mLower = (d.merchant_name ?? '').toLowerCase()
          
          // Check if descriptions match or if one contains the other
          const descMatch = dLower.includes(descLower) || descLower.includes(dLower)
          const merchantMatch = mLower && (mLower.includes(descLower) || descLower.includes(mLower))
          
          if (descMatch || merchantMatch) {
            resultRow.isDuplicateFuzzy = true
            fuzzyDuplicateCount++
            isDuplicateProcessed = true
            break
          }
        }
      }

      if (!isDuplicateProcessed && !resultRow.isDuplicateFuzzy) {
        validCount++
      }

      resultRow.mapped = {
        id: uuidv4(),
        account_id: options.accountId,
        type,
        status: 'posted',
        amount: ['expense', 'income', 'loan_payment', 'adjustment'].includes(type) ? new Big(amount).abs().toFixed(4) : amount,
        occurred_on,
        description,
        merchant_name,
        notes: (mapping.notesColumn ? rowDict[mapping.notesColumn] : null)?.trim() || null,
        category_id: finalCategoryId,
        external_ref: (mapping.externalRefColumn ? rowDict[mapping.externalRefColumn] : null)?.trim() || null,
        hash,
        currency_code: account.currency_code,
      }
    } else {
      invalidCount++
    }

    parsedRows.push(resultRow)
  }

  return {
    parsedRows,
    totalCount: parsedRows.length,
    validCount,
    invalidCount,
    duplicateCount,
    fuzzyDuplicateCount
  }
}

export async function commitImport(
  accountId: string,
  fileName: string,
  previewResult: PreviewCsvResult,
  sourceName: string = 'CSV Import'
): Promise<CommitImportResult> {
  const accountsRepo = createAccountsRepo()
  const transactionsRepo = createTransactionsRepo()
  const importBatchesRepo = createImportBatchesRepo()
  const investmentRepo = createInvestmentTransactionsRepo()
  const securitiesRepo = createSecuritiesRepo()

  const account = await accountsRepo.getById(accountId)
  if (!account) throw new Error('Account not found')

  // Expecting validRows to filter out user-rejected rows (e.g., fuzzy dupes if skipped)
  const validRows = previewResult.parsedRows.filter(r => r.isValid && !r.isDuplicate && !r.isDuplicateFuzzy && (r.mapped || r.mappedInvestment || r.isOpeningBalance))

  if (validRows.length === 0) {
    return {
      importBatchId: '',
      importedCount: 0,
      skippedDuplicateCount: previewResult.duplicateCount,
      invalidRowCount: previewResult.invalidCount,
      updatedBalance: account.opening_balance, // Not fully accurate but 0 import means no change
    }
  }

  // Creates the import batch
  const batch = await importBatchesRepo.create({
    source_name: sourceName,
    file_name: fileName,
    row_count: validRows.length,
    metadata: previewResult.metadata
  })

  const now = new Date().toISOString()
  
  // Split rows into standard vs investment vs opening balance
  const openingBalanceRows = validRows.filter(r => r.isOpeningBalance)
  const standardRows = validRows.filter(r => r.mapped && !r.mappedInvestment && !r.isOpeningBalance)
  const investmentRows = validRows.filter(r => !!r.mappedInvestment && !r.isOpeningBalance)

  if (openingBalanceRows.length > 0) {
    const ob = openingBalanceRows[0]
    if (ob.mappedOpeningBalance) {
      await accountsRepo.update(accountId, {
        name: account.name,
        type: account.type,
        classification: account.classification,
        currency_code: account.currency_code,
        opening_balance: ob.mappedOpeningBalance.amount,
        opening_balance_date: ob.mappedOpeningBalance.date,
        interest_rate: account.interest_rate,
        rate_type: account.rate_type,
        term_months: account.term_months,
        original_balance: account.original_balance,
        institution_name: account.institution_name,
        notes: account.notes
      })
    }
  }

  const txnsToInsert: Transaction[] = standardRows.map(r => {
    const m = r.mapped!
    return {
      id: m.id!,
      account_id: m.account_id!,
      type: m.type!,
      status: m.status!,
      amount: m.amount!,
      currency_code: account.currency_code, // Bind to actual account currency
      occurred_on: m.occurred_on!,
      description: m.description!,
      merchant_name: m.merchant_name!,
      notes: m.notes!,
      category_id: m.category_id ?? null,
      transfer_group_id: null,
      import_batch_id: batch.id,
      parent_id: null,
      external_ref: m.external_ref!,
      hash: m.hash!,
      tags: [],
      created_at: now,
      updated_at: now,
    }
  })

  // Bulk Insert via Repo
  if (txnsToInsert.length > 0) {
    await transactionsRepo.bulkCreate(txnsToInsert)
  }

  // Handle Investments
  if (investmentRows.length > 0) {
    // We need to resolve security IDs
    const existingSecurities = await securitiesRepo.list()
    
    for (const r of investmentRows) {
      const inv = r.mappedInvestment!
      let securityId: string | null = null
      
      if (inv.security_name) {
        let sec: import('@/modules/wealth/securitiesRepo').Security | undefined | null = existingSecurities.find(s => s.name.toLowerCase() === inv.security_name.toLowerCase() || s.symbol.toLowerCase() === inv.security_name.toLowerCase())
        if (!sec) {
          // Auto-create missing security
          sec = await securitiesRepo.create({
            name: inv.security_name,
            symbol: inv.security_name.substring(0, 8).toUpperCase().replace(/[^A-Z0-9]/g, ''),
            type: 'stock',
            currency_code: account.currency_code
          })
          if (sec) {
            existingSecurities.push(sec)
          }
        }
        securityId = sec ? sec.id : null
      }
      
      const payload: CreateInvestmentTransactionInput = {
        account_id: inv.account_id,
        security_id: securityId,
        type: inv.type,
        occurred_on: inv.occurred_on,
        units: inv.units,
        price: inv.price,
        amount: inv.amount,
        commission: inv.commission,
        notes: inv.notes ? '[Import Batch: ' + batch.id + '] ' + inv.notes : '[Import Batch: ' + batch.id + ']'
      }
      
      await investmentRepo.create(payload)
    }
  }

  // Recalculate balance optionally, or just fetch it
  const accountsWithBalances = await accountsRepo.listWithBalances(true)
  const updatedAccount = accountsWithBalances.find(a => a.id === accountId)

  return {
    importBatchId: batch.id,
    importedCount: validRows.length,
    skippedDuplicateCount: previewResult.duplicateCount,
    invalidRowCount: previewResult.invalidCount,
    updatedBalance: updatedAccount?.current_balance ?? '0.0000'
  }
}
