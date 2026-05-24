import { v4 as uuid } from 'uuid'
import Big from 'big.js'
import { createTransactionsRepo, type Transaction } from './transactionsRepo'
import { createAutomationRulesRepo } from '@/modules/automation/automationRulesRepo'
import { applyRules } from '@/services/rulesEngineService'
import { createAccountsRepo } from '@/modules/accounts/accountsRepo'
import { createCategoriesRepo } from '@/modules/categories/categoriesRepo'
import type { ParsedCsvRow, PreviewCsvResult } from './importCsvService'
import type { TransactionType } from './transactionsRepo'

export interface ParseQifOptions {
  accountId: string
  fileName: string
  rawQifText: string
  dateFormat: string // DD/MM/YYYY, MM/DD/YYYY, etc.
  skipDuplicates: boolean
  skipFuzzyDuplicates: boolean
}

function parseQifDate(dateStr: string, format: string): string | null {
  if (!dateStr) return null
  // QIF dates sometimes have ' or / or -
  // Handle the 'XX' year separator Quicken sometimes uses for post-2000
  const cleanDate = dateStr.replace("'", '/').trim()
  const parts = cleanDate.split(/[\/\-\.\s]+/)
  if (parts.length < 3) return null

  const d = parseInt(parts[0], 10)
  const m = parseInt(parts[1], 10)
  const yPart = parts[2]
  const y = parseInt(yPart, 10)

  // Heuristic for m/d swap or MMM support if we want, 
  // but let's stick to the requested format first.
  
  const tryFormat = (year: number, month: number, day: number) => {
    if (isNaN(year) || isNaN(month) || isNaN(day)) return null
    if (year < 100) year += year < 50 ? 2000 : 1900
    if (month < 1 || month > 12) return null
    if (day < 1 || day > 31) return null
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  }

  if (format === 'DD/MM/YYYY' || format === 'DD/MM/YY') {
    return tryFormat(y, m, d)
  } else if (format === 'MM/DD/YYYY' || format === 'MM/DD/YY') {
    return tryFormat(y, d, m) // swap d/m
  }
  
  // Fallback: try both
  return tryFormat(y, m, d) || tryFormat(y, d, m)
}

function parseQifAmount(amountStr: string): string | null {
  if (!amountStr) return null
  // QIF amounts can have commas as thousands separators
  const clean = amountStr.replace(/,/g, '').trim()
  const parsed = parseFloat(clean)
  if (isNaN(parsed)) return null
  return parsed.toFixed(4)
}

/**
 * Ensures a category hierarchy exists in the database.
 * Supports "Parent:Child" or "Parent/Child" formats.
 */
async function ensureCategoryHierarchy(
  fullName: string, 
  kind: 'income' | 'expense', 
  existingCategories: any[], 
  repo: any
): Promise<string | null> {
  const parts = fullName.split(/[:\/]/).map(p => p.trim()).filter(p => !!p)
  let parentId: string | null = null
  let finalCatId: string | null = null

  for (const part of parts) {
    // Try to find existing category with this name and parent
    let matched = existingCategories.find(c => 
      c.name.toLowerCase() === part.toLowerCase() && 
      (c.parent_id === parentId || (!c.parent_id && !parentId))
    )

    if (!matched) {
      // Create missing category
      const newCat = await repo.create({
        name: part,
        kind,
        parent_id: parentId
      })
      if (newCat) {
        existingCategories.push(newCat)
        matched = newCat
      }
    }

    if (matched) {
      parentId = matched.id
      finalCatId = matched.id
    } else {
      // If creation failed for some reason
      return null
    }
  }

  return finalCatId
}

export async function parseAndPreviewQif(options: ParseQifOptions): Promise<PreviewCsvResult> {
  const transactionsRepo = createTransactionsRepo()
  const rulesRepo = createAutomationRulesRepo()

  const accountsRepo = createAccountsRepo()
  const categoriesRepo = createCategoriesRepo()
  const [existingHashes, rules, account, categories] = await Promise.all([
    transactionsRepo.getHashesByAccount(options.accountId),
    rulesRepo.list(),
    accountsRepo.getById(options.accountId),
    categoriesRepo.list()
  ])

  if (!account) throw new Error('Account not found')

  const lines = options.rawQifText.split(/\r?\n/)
  const parsedRows: ParsedCsvRow[] = []
  
  let currentTxn: Partial<Transaction> & { raw: Record<string, string> } | null = null
  
  const finishTransaction = async (txn: typeof currentTxn) => {
    if (!txn) return
    
    const resultRow: ParsedCsvRow = {
      raw: txn.raw,
      isValid: false,
      errors: [],
      isDuplicate: false,
      isDuplicateFuzzy: false,
    }

    const dateStr = txn.raw['D']
    const amountStr = txn.raw['T']
    const description = (txn.raw['P'] || txn.raw['Y'] || '').trim()
    const memo = txn.raw['M']
    
    const occurred_on = parseQifDate(dateStr, options.dateFormat)
    const amount = parseQifAmount(amountStr)

    const qifAction = txn.raw['N']?.trim().toLowerCase() || ''
    const isInvestment = ['buy', 'sell', 'div', 'shrin', 'shrout', 'reinv', 'cg', 'shrsin', 'shrsout'].some(a => qifAction.includes(a))

    if (!occurred_on) resultRow.errors.push('Invalid Date')
    if (amount === null) resultRow.errors.push('Invalid Amount')
    if (!description) resultRow.errors.push('Missing Payee/Description')

    if (resultRow.errors.length === 0 && occurred_on && amount !== null && description) {
      resultRow.isValid = true

      if (description.toLowerCase() === 'opening balance') {
        resultRow.isOpeningBalance = true
        resultRow.mappedOpeningBalance = { date: occurred_on, amount }
        resultRow.hash = `${options.accountId}|${occurred_on}|${amount}|OPENING_BALANCE`
        parsedRows.push(resultRow)
        return
      }

      let type: TransactionType = parseFloat(amount) >= 0 ? 'income' : 'expense'
      if (account.type === 'loan' && type === 'income') {
        type = 'loan_payment'
      }
      
      // Category Mapping (QIF 'L' field)
      const qifCategoryName = (txn.raw['L'] || '').trim()
      let finalCategoryId: string | null = null
      const isQifTransfer = qifCategoryName.startsWith('[')

      if (isQifTransfer) {
        type = 'transfer'
      } else if (qifCategoryName) {
        console.log(`[QIF Import] Attempting to match category: "${qifCategoryName}"`)
        
        // 1. Try exact match (case-insensitive)
        let matchedCategory = categories.find(c => c.name.toLowerCase() === qifCategoryName.toLowerCase())
        
        // 2. Try matching the leaf category if it's a hierarchy (e.g., "Food:Groceries" -> "Groceries")
        if (!matchedCategory && (qifCategoryName.includes(':') || qifCategoryName.includes('/'))) {
          const parts = qifCategoryName.split(/[:\/]/)
          const leafName = parts[parts.length - 1].trim()
          matchedCategory = categories.find(c => c.name.toLowerCase() === leafName.toLowerCase())
        }

        if (matchedCategory) {
          console.log(`[QIF Import] Matched to Covely category: "${matchedCategory.name}" (${matchedCategory.id})`)
          finalCategoryId = matchedCategory.id
        } else {
          console.log(`[QIF Import] No match found for "${qifCategoryName}". Creating it...`)
          finalCategoryId = await ensureCategoryHierarchy(
            qifCategoryName, 
            type === 'income' ? 'income' : 'expense', 
            categories, 
            categoriesRepo
          )
          if (finalCategoryId) {
            console.log(`[QIF Import] Created/Ensured category: "${qifCategoryName}" -> ${finalCategoryId}`)
          }
        }
      } else {
        console.log(`[QIF Import] No category tag (L) found in raw transaction:`, txn.raw)
      }

      // Rules Engine (Fallback)
      let merchant_name: string | null = null
      const ruleMatches = applyRules(rules, { description, merchant_name: null, amount, type })
      
      if (!finalCategoryId && !isQifTransfer) {
        finalCategoryId = ruleMatches.categoryId
      }
      
      merchant_name = ruleMatches.merchantName

      // Hash
      const hash = `${options.accountId}|${occurred_on}|${amount}|${description}`
      resultRow.hash = hash
      
      if (options.skipDuplicates && existingHashes.has(hash)) {
        resultRow.isDuplicate = true
      } else if (options.skipFuzzyDuplicates) {
        const potentialDupes = await transactionsRepo.getPotentialDuplicates(options.accountId, occurred_on, amount)
        if (potentialDupes.some(d => (d.description ?? '').toLowerCase().includes(description.toLowerCase()) || description.toLowerCase().includes((d.description ?? '').toLowerCase()))) {
           resultRow.isDuplicateFuzzy = true
        }
      }

      if (isInvestment) {
        const action = qifAction
        let invType: 'buy' | 'sell' | 'deposit' | 'withdraw' = 'buy'
        
        if (action.includes('sell') || action.includes('shrout') || action.includes('shrsout') || action.includes('cg')) invType = 'sell'
        else if (action.includes('div') || action.includes('reinv') || action.includes('dep')) invType = 'deposit'
        else if (action.includes('withdraw')) invType = 'withdraw'

        const priceStr = txn.raw['I']?.trim() || null
        const qtyStr = txn.raw['Q']?.trim() || '0'
        const commStr = txn.raw['O']?.trim() || '0'
        const securityName = (txn.raw['Y'] || description).trim()

        resultRow.isInvestment = true
        resultRow.mappedInvestment = {
          account_id: options.accountId,
          security_name: securityName,
          type: invType,
          occurred_on,
          units: parseFloat(qtyStr.replace(/,/g, '')) || 0,
          price: priceStr ? parseFloat(priceStr.replace(/,/g, '')).toFixed(4) : null,
          amount: new Big(amount).abs().toFixed(4),
          commission: parseFloat(commStr.replace(/,/g, '')).toFixed(4),
          notes: memo || null,
          hash
        }
      } else {
        resultRow.mapped = {
          id: uuid(),
          account_id: options.accountId,
          type,
          status: 'posted',
          amount,
          occurred_on,
          description,
          merchant_name,
          notes: memo || null,
          category_id: finalCategoryId,
          category_name: categories.find(c => c.id === finalCategoryId)?.name || null,
          hash,
          currency_code: account.currency_code,
          tags: [],
        }
      }
    }
    
    parsedRows.push(resultRow)
  }

  for (let line of lines) {
    line = line.trim()
    if (!line) continue
    
    if (line.startsWith('!')) {
      // Header line, just ignore for now or use to set context
      continue
    }

    if (line === '^') {
      // End of record
      if (currentTxn) {
        await finishTransaction(currentTxn)
        currentTxn = null
      }
      continue
    }

    const code = line[0]
    const value = line.substring(1)
    
    if (!currentTxn) {
      currentTxn = { raw: {} }
    }
    currentTxn.raw[code] = value
  }

  // Handle last record if ^ was missing
  if (currentTxn) await finishTransaction(currentTxn)

  return {
    parsedRows,
    totalCount: parsedRows.length,
    validCount: parsedRows.filter(r => r.isValid && !r.isDuplicate && !r.isDuplicateFuzzy).length,
    invalidCount: parsedRows.filter(r => !r.isValid).length,
    duplicateCount: parsedRows.filter(r => r.isDuplicate).length,
    fuzzyDuplicateCount: parsedRows.filter(r => r.isDuplicateFuzzy).length,
  }
}
