import { parse as parseOfx } from 'ofx-js'
import { v4 as uuid } from 'uuid'
import { createTransactionsRepo } from './transactionsRepo'
import { createAutomationRulesRepo } from '@/modules/automation/automationRulesRepo'
import { createAccountsRepo } from '@/modules/accounts/accountsRepo'
import { createCategoriesRepo } from '@/modules/categories/categoriesRepo'
import { applyRules } from '@/services/rulesEngineService'
import type { ParsedCsvRow, PreviewCsvResult } from './importCsvService'
import type { TransactionType } from './transactionsRepo'

export interface ParseOfxOptions {
  accountId: string
  fileName: string
  rawOfxText: string
  skipDuplicates: boolean
  skipFuzzyDuplicates: boolean
}

/**
 * OFX Dates are usually YYYYMMDDHHMMSS or YYYYMMDD
 */
function parseOfxDate(dateStr: string): string | null {
  if (!dateStr) return null
  // We only care about the first 8 characters YYYYMMDD
  const y = dateStr.substring(0, 4)
  const m = dateStr.substring(4, 6)
  const d = dateStr.substring(6, 8)
  
  if (y.length === 4 && m.length === 2 && d.length === 2) {
    return `${y}-${m}-${d}`
  }
  return null
}

function parseOfxAmount(amountStr: string): string | null {
  if (!amountStr) return null
  const clean = amountStr.replace(/,/g, '').trim()
  const parsed = parseFloat(clean)
  if (isNaN(parsed)) return null
  return parsed.toFixed(4)
}

function ensureXmlCompliance(ofx: string): string {
  // 1. Find where the first tag starts
  const startTagIndex = ofx.indexOf('<')
  if (startTagIndex === -1) return ofx
  
  // Strip everything before the first tag (the header)
  let body = ofx.substring(startTagIndex)
  
  // 2. Escape ampersands strictly
  body = body.replace(/&/g, '&amp;').replace(/&amp;(amp|lt|gt|quot|apos);/g, '&$1;')

  // 3. Smart & Container-aware tag closing
  // We define tags that we KNOW are containers (they have children tags, not just values).
  const containers = [
    'OFX', 'SIGNONMSGSRSV1', 'SONRS', 'STATUS', 'BANKMSGSRSV1', 
    'STMTTRNRS', 'STMTRS', 'BANKTRANLIST', 'STMTTRN', 
    'CREDITCARDMSGSRSV1', 'CCSTMTTRNRS', 'CCSTMTRS', 'LEDGERBAL', 'AVAILBAL'
  ]

  // We look for any tag <TAG> followed by content until the next <.
  // The negative lookahead (?!\s*<\/\1>) ensures we don't add a closing tag 
  // if the file already has one (preventing double-closing errors).
  body = body.replace(/<([A-Z0-9_]+)>([^<]*)(?!\s*<\/\1>)/g, (match, tag, content) => {
    if (containers.includes(tag.toUpperCase())) {
      // It's a container, leave its opening tag alone.
      return match
    }
    // It's a leaf/data tag and it's missing a closing tag, add it.
    return `<${tag}>${content.trim()}</${tag}>`
  })
  
  // 4. Final cleanup: remove excessive whitespace between tags
  body = body.replace(/>\s+</g, '><')

  return body
}

/**
 * A robust fallback parser that doesn't rely on valid XML.
 * It manually "scrapes" STMTTRN blocks using regex.
 */
function fallbackParseOfx(raw: string): any {
  const isCC = raw.includes('CREDITCARDMSGSRSV1')
  const transactions: any[] = []
  
  // Split into potential transaction blocks
  const blocks = raw.split(/<STMTTRN>/i)
  if (blocks.length > 1) {
    // index 0 is pre-transaction junk
    for (let i = 1; i < blocks.length; i++) {
      let block = blocks[i]
      // Trim the block at the closing tag or the start of the next structural section
      const endIdx = block.search(/<\/STMTTRN>|<\/?(BANKTRANLIST|STMTRS|STMTTRNRS|CCSTMTRS|CCSTMTTRNRS)/i)
      if (endIdx !== -1) {
        block = block.substring(0, endIdx)
      }

      const entry: any = {}
      const fields = ['TRNTYPE', 'DTPOSTED', 'TRNAMT', 'FITID', 'NAME', 'MEMO']
      fields.forEach(f => {
        const regex = new RegExp(`<${f}>([^<\\r\\n]+)`, 'i')
        const match = block.match(regex)
        if (match) {
          entry[f] = match[1].trim()
        }
      })
      
      if (entry.DTPOSTED || entry.TRNAMT || entry.NAME) {
        transactions.push(entry)
      }
    }
  }

  // Mimic the nested structure expected by downstream logic
  if (isCC) {
    return { OFX: { CREDITCARDMSGSRSV1: { CCSTMTTRNRS: { CCSTMTRS: { BANKTRANLIST: { STMTTRN: transactions } } } } } }
  }
  return { OFX: { BANKMSGSRSV1: { STMTTRNRS: { STMTRS: { BANKTRANLIST: { STMTTRN: transactions } } } } } }
}

export async function parseAndPreviewOfx(options: ParseOfxOptions): Promise<PreviewCsvResult> {
  const transactionsRepo = createTransactionsRepo()
  const rulesRepo = createAutomationRulesRepo()

  const accountsRepo = createAccountsRepo()
  const categoriesRepo = createCategoriesRepo()
  const [existingHashes, existingExternalRefs, rules, account, categories] = await Promise.all([
    transactionsRepo.getHashesByAccount(options.accountId),
    transactionsRepo.getExternalRefsByAccount(options.accountId),
    rulesRepo.list(),
    accountsRepo.getById(options.accountId),
    categoriesRepo.list()
  ])

  if (!account) throw new Error('Account not found')

  try {
    let ofxData: any
    try {
      const cleanedOfx = ensureXmlCompliance(options.rawOfxText)
      ofxData = await parseOfx(cleanedOfx)
    } catch (e) {
      console.warn('Primary OFX parser failed, using fallback regex parser...', e)
      ofxData = fallbackParseOfx(options.rawOfxText)
    }
    
    // OFX structure is nested and can vary between Bank and Credit Card
    let transactionsList: any[] = []
    let sourceTotal: string | undefined = undefined
    
    // Try Bank Statement
    const bankMsgRs = ofxData?.OFX?.BANKMSGSRSV1?.STMTTRNRS?.STMTRS
    if (bankMsgRs?.BANKTRANLIST?.STMTTRN) {
      transactionsList = Array.isArray(bankMsgRs.BANKTRANLIST.STMTTRN) ? bankMsgRs.BANKTRANLIST.STMTTRN : [bankMsgRs.BANKTRANLIST.STMTTRN]
      sourceTotal = bankMsgRs.LEDGERBAL?.BALAMT
    } else {
      // Try Credit Card Statement
      const ccMsgRs = ofxData?.OFX?.CREDITCARDMSGSRSV1?.CCSTMTTRNRS?.CCSTMTRS
      if (ccMsgRs?.BANKTRANLIST?.STMTTRN) {
        transactionsList = Array.isArray(ccMsgRs.BANKTRANLIST.STMTTRN) ? ccMsgRs.BANKTRANLIST.STMTTRN : [ccMsgRs.BANKTRANLIST.STMTTRN]
        sourceTotal = ccMsgRs.LEDGERBAL?.BALAMT
      } else {
        // Try Investment Statement (Fallback to raw STMTTRN array parsing if nested)
        const invMsgRs = ofxData?.OFX?.INVSTMTMSGSRSV1?.INVSTMTTRNRS?.INVSTMTRS
        if (invMsgRs?.INVTRANLIST?.INVBANKTRAN) {
           const invTxns = Array.isArray(invMsgRs.INVTRANLIST.INVBANKTRAN) ? invMsgRs.INVTRANLIST.INVBANKTRAN : [invMsgRs.INVTRANLIST.INVBANKTRAN]
           transactionsList = invTxns.map((t: any) => ({ ...t.STMTTRN, _isInvestment: true }))
        }
      }
    }

    const parsedRows: ParsedCsvRow[] = []

    for (const item of transactionsList) {
      const resultRow: ParsedCsvRow = {
        raw: item,
        isValid: false,
        errors: [],
        isDuplicate: false,
        isDuplicateFuzzy: false,
      }

      const dateStr = item.DTPOSTED || item.DTUSER
      const amountStr = item.TRNAMT
      const description = (item.NAME || item.MEMO || '').trim()
      const memo = item.MEMO
      const fitid = item.FITID

      const occurred_on = parseOfxDate(dateStr)
      const amount = parseOfxAmount(amountStr)

      if (!occurred_on) resultRow.errors.push('Invalid Date')
      if (amount === null) resultRow.errors.push('Invalid Amount')
      if (!description) resultRow.errors.push('Missing Payee/Description')

      if (resultRow.errors.length === 0 && occurred_on && amount !== null) {
        resultRow.isValid = true
        let type: TransactionType = parseFloat(amount) >= 0 ? 'income' : 'expense'
        if (account.type === 'loan' && type === 'income') {
          type = 'loan_payment'
        }
        
        // Rules Engine
        const ruleMatches = applyRules(rules, { description, merchant_name: null, amount, type })
        const finalCategoryId = ruleMatches.categoryId
        const merchant_name = ruleMatches.merchantName

        // Hash & FITID Duplicate Check
        const hash = `${options.accountId}|${occurred_on}|${amount}|${description}`
        resultRow.hash = hash

        if (options.skipDuplicates) {
          // OFX FITID is the primary unique identifier
          if (fitid && existingExternalRefs.has(fitid)) {
             resultRow.isDuplicate = true
          } else if (existingHashes.has(hash)) {
             resultRow.isDuplicate = true
          }
        } 
        
        if (!resultRow.isDuplicate && options.skipFuzzyDuplicates) {
          const potentialDupes = await transactionsRepo.getPotentialDuplicates(options.accountId, occurred_on, amount)
          if (potentialDupes.some(d => (d.description ?? '').toLowerCase().includes(description.toLowerCase()) || description.toLowerCase().includes((d.description ?? '').toLowerCase()))) {
             resultRow.isDuplicateFuzzy = true
          }
        }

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
          external_ref: fitid || null,
          category_id: finalCategoryId,
          category_name: categories.find(c => c.id === finalCategoryId)?.name || null,
          hash,
          currency_code: account.currency_code,
          tags: item._isInvestment ? ['unsupported_investment'] : []
        }
      }
      
      parsedRows.push(resultRow)
    }

    return {
      parsedRows,
      totalCount: parsedRows.length,
      validCount: parsedRows.filter(r => r.isValid && !r.isDuplicate && !r.isDuplicateFuzzy).length,
      invalidCount: parsedRows.filter(r => !r.isValid).length,
      duplicateCount: parsedRows.filter(r => r.isDuplicate).length,
      fuzzyDuplicateCount: parsedRows.filter(r => r.isDuplicateFuzzy).length,
      metadata: sourceTotal !== undefined ? { source_total: sourceTotal } : undefined
    }

  } catch (error: any) {
    throw new Error('Failed to parse OFX file: ' + error.message)
  }
}
