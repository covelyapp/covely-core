import { useDb } from '@/composables/useDb'
import { createTransactionsRepo } from '@/modules/transactions/transactionsRepo'
import { createAccountsRepo } from '@/modules/accounts/accountsRepo'
import Big from 'big.js'

export interface RecalculateOptions {
  accountId: string
  rebuildSnapshots?: boolean
}

export interface RecalculateOutput {
  transactionCount: number
  historyRange: { from: string | null; to: string | null }
  startingBalance: string
  endingBalance: string
}

/**
 * Replays every transaction on an account in chronological order to 
 * verify or reconstruct the "current_balance" and historical snapshot consistency.
 */
export async function recalculateAccountBalanceHistory(options: RecalculateOptions): Promise<RecalculateOutput> {
  const db = useDb()
  const accountsRepo = createAccountsRepo()
  const transactionsRepo = createTransactionsRepo()

  // 1. Get the account (need opening_balance)
  const account = await accountsRepo.getById(options.accountId)
  if (!account) throw new Error('Account not found')

  // 2. Fetch all transactions (standard + investment) for this account
  const [standardTxns, investmentTxns] = await Promise.all([
    transactionsRepo.list({ account_id: options.accountId }),
    db.select<any>('SELECT * FROM investment_transactions WHERE account_id = ?', [options.accountId])
  ])

  // 3. Filter by opening balance date to match SQL logic (only for loans)
  const isLoan = account.type === 'loan'
  const startDate = account.opening_balance_date
  const filterByDate = (t: { occurred_on: string }) => !isLoan || !startDate || t.occurred_on >= startDate

  const allTxns = [
    ...standardTxns.filter(filterByDate).map(t => ({ 
      type: t.type,
      amount: t.amount, 
      status: t.status,
      occurred_on: t.occurred_on,
      created_at: t.created_at
    })),
    ...investmentTxns.filter(filterByDate).map(it => ({ 
      type: 'investment',
      amount: it.amount, 
      status: 'posted',
      occurred_on: it.occurred_on,
      created_at: it.created_at
    }))
  ]

  // Sort chronologically
  allTxns.sort((a, b) => {
    const d = a.occurred_on.localeCompare(b.occurred_on)
    if (d !== 0) return d
    return (a.created_at || '').localeCompare(b.created_at || '')
  })

  // 4. Replay
  let currentBalance = new Big(account.opening_balance || '0')
  const historyRange = { 
    from: allTxns.length > 0 ? allTxns[0].occurred_on : null, 
    to: allTxns.length > 0 ? allTxns[allTxns.length - 1].occurred_on : null 
  }

  const multiplier = account.classification === 'liability' ? -1 : 1

  for (const txn of allTxns) {
    if (txn.status === 'void') continue
    
    let amount = new Big(txn.amount || 0)
    
    // Standardize signing: expense is negative, income is positive
    if (txn.type === 'expense') {
      amount = amount.abs().times(-1)
    } else if (txn.type === 'income' || txn.type === 'loan_payment') {
      amount = amount.abs()
    }
    
    currentBalance = currentBalance.plus(amount.times(multiplier))
  }

  // 5. Results
  return {
    startingBalance: account.opening_balance || '0.00',
    endingBalance: currentBalance.toFixed(2),
    transactionCount: allTxns.length,
    historyRange,
  }
}
