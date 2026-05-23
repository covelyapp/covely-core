import { useDb } from '@/composables/useDb'
import { createAccountsRepo } from '@/modules/accounts/accountsRepo'
import { createTransactionsRepo } from '@/modules/transactions/transactionsRepo'
import { createSecuritiesRepo } from '@/modules/wealth/securitiesRepo'
import { createInvestmentTransactionsRepo } from '@/modules/wealth/investmentTransactionsRepo'
import { createBudgetsRepo } from '@/modules/budgets/budgetsRepo'
import { createAutomationRulesRepo } from '@/modules/automation/automationRulesRepo'
import { v4 as uuidv4 } from 'uuid'
import { rebuildWeeklySnapshots } from './historicalNetWorthService'

export function useDemoDataService() {
  const db = useDb()
  const accountsRepo = createAccountsRepo()
  const transactionsRepo = createTransactionsRepo()
  const securitiesRepo = createSecuritiesRepo()
  const investmentRepo = createInvestmentTransactionsRepo()
  const budgetsRepo = createBudgetsRepo()
  const rulesRepo = createAutomationRulesRepo()

  async function seedDemoData() {
    console.log('[DemoData] Starting seeding process...')
    try {
      console.log('[DemoData] Wiping all existing data...')
      await wipeAllData()

      console.log('[DemoData] Seeding categories...')
      await seedStandardCategories()

      console.log('[DemoData] Seeding accounts...')
      const accountMap = await seedAccounts()

      console.log('[DemoData] Seeding securities...')
      const securityMap = await seedSecurities()

      console.log('[DemoData] Seeding investment transactions...')
      await seedInvestmentTransactions(accountMap, securityMap)

      console.log('[DemoData] Seeding normal transactions...')
      await seedTransactions(accountMap)

      console.log('[DemoData] Seeding automation rules...')
      await seedAutomationRules()

      console.log('[DemoData] Seeding budgets...')
      await seedBudgets()

      console.log('[DemoData] Rebuilding weekly snapshots...')
      await rebuildWeeklySnapshots(6)

      console.log('[DemoData] Seeding complete!')
      return true
    } catch (e: any) {
      console.error('[DemoData] SEEDING FAILED:', e)
      throw e
    }
  }

  async function wipeAllData() {
    const tables = [
      'net_worth_snapshots',
      'investment_transactions',
      'transactions',
      'automation_rules',
      'security_prices',
      'budgets',
      'accounts',
      'categories'
    ]
    for (const table of tables) {
      await db.execute(`DELETE FROM ${table}`)
    }
  }

  async function seedStandardCategories() {
    const categories = [
      // Income
      { id: 'cat-inc-000', name: 'Income', kind: 'income', parent_id: null, color: '#18a058', icon: '💰' },
      { id: 'cat-inc-001', name: 'Salary & Wages', kind: 'income', parent_id: 'cat-inc-000', color: '#18a058', icon: '💼' },
      { id: 'cat-inc-003', name: 'Dividend', kind: 'income', parent_id: 'cat-inc-000', color: '#36b86e', icon: '📈' },
      { id: 'cat-inc-004', name: 'Rental', kind: 'income', parent_id: 'cat-inc-000', color: '#36b86e', icon: '🏠' },
      { id: 'cat-inc-006', name: 'Refund', kind: 'income', parent_id: 'cat-inc-000', color: '#7ec8a0', icon: '🧾' },
      // Housing
      { id: 'cat-hou-000', name: 'Housing', kind: 'expense', parent_id: null, color: '#4096ff', icon: '🏡' },
      { id: 'cat-hou-001', name: 'Rent', kind: 'expense', parent_id: 'cat-hou-000', color: '#4096ff', icon: '🔑' },
      // Utilities
      { id: 'cat-utl-000', name: 'Utilities', kind: 'expense', parent_id: null, color: '#722ed1', icon: '⚡' },
      { id: 'cat-utl-001', name: 'Electricity', kind: 'expense', parent_id: 'cat-utl-000', color: '#9254de', icon: '💡' },
      { id: 'cat-utl-004', name: 'Internet', kind: 'expense', parent_id: 'cat-utl-000', color: '#b37feb', icon: '📶' },
      // Groceries
      { id: 'cat-groc-000', name: 'Groceries', kind: 'expense', parent_id: null, color: '#fa8c16', icon: '🛒' },
      // Dining
      { id: 'cat-din-000', name: 'Dining & Eating Out', kind: 'expense', parent_id: null, color: '#d4380d', icon: '🍽️' },
      { id: 'cat-din-003', name: 'Takeaway', kind: 'expense', parent_id: 'cat-din-000', color: '#ff7a45', icon: '🥡' },
      // Transport
      { id: 'cat-trn-000', name: 'Transport', kind: 'expense', parent_id: null, color: '#08979c', icon: '🚗' },
      // Entertainment
      { id: 'cat-ent-000', name: 'Entertainment', kind: 'expense', parent_id: null, color: '#c41d7f', icon: '🎬' },
      { id: 'cat-ent-001', name: 'Streaming Services', kind: 'expense', parent_id: 'cat-ent-000', color: '#c41d7f', icon: '📺' },
      // Shopping
      { id: 'cat-shp-000', name: 'Shopping', kind: 'expense', parent_id: null, color: '#531dab', icon: '🛍️' },
      // Financial
      { id: 'cat-fin-000', name: 'Financial', kind: 'expense', parent_id: null, color: '#595959', icon: '🏦' },
      { id: 'cat-fin-repayment', name: 'Loan Repayment', kind: 'expense', parent_id: 'cat-fin-000', color: '#595959', icon: '🏦' },
      { id: 'cat-fin-interest', name: 'Interest Paid', kind: 'expense', parent_id: 'cat-fin-000', color: '#d03050', icon: '📈', is_excluded_from_reports: 1 },
    ]

    for (const cat of categories) {
      await db.execute(
        `INSERT INTO categories (id, name, kind, parent_id, color, icon, is_excluded_from_reports, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          cat.id, 
          cat.name, 
          cat.kind, 
          cat.parent_id, 
          cat.color, 
          cat.icon, 
          (cat as any).is_excluded_from_reports ? 1 : 0, 
          new Date().toISOString(), 
          new Date().toISOString()
        ]
      )
    }
  }

  async function seedAccounts() {
    const accountConfigs = [
      { name: 'Everyday Checking', type: 'checking', classification: 'asset', balance: 5420.50, openingDate: '2023-01-01' },
      { name: 'High Interest Savings', type: 'savings', classification: 'asset', balance: 42150.00, openingDate: '2023-01-01' },
      { name: 'Platinum Credit Card', type: 'credit_card', classification: 'liability', balance: -1240.20, openingDate: '2023-01-01' },
      { name: 'Brokerage (USD)', type: 'investment', classification: 'asset', balance: 0, currency: 'USD', openingDate: '2023-01-01' },
      { name: 'Primary Residence', type: 'property', classification: 'asset', balance: 900000.00, openingDate: '2023-01-01' },
      { 
        name: 'Home Loan', 
        type: 'loan', 
        classification: 'liability', 
        balance: 600000.00, 
        openingDate: '2023-01-01',
        interest_rate: '6.25',
        rate_type: 'fixed',
        term_months: 360,
        original_balance: '600000.00'
      },
    ]

    const accountMap: Record<string, string> = {}
    for (const acc of accountConfigs) {
      const created = await accountsRepo.create({
        name: acc.name,
        type: acc.type as any,
        classification: acc.classification as any,
        currency_code: acc.currency || 'AUD',
        opening_balance: acc.balance.toString(),
        opening_balance_date: acc.openingDate,
        interest_rate: (acc as any).interest_rate || null,
        rate_type: (acc as any).rate_type || null,
        term_months: (acc as any).term_months || null,
        original_balance: (acc as any).original_balance || null,
      })
      if (created) accountMap[acc.name] = created.id
    }
    return accountMap
  }

  async function seedSecurities() {
    const securityConfigs = [
      { symbol: 'AAPL', name: 'Apple Inc.', type: 'stock', currency_code: 'USD' },
      { symbol: 'TSLA', name: 'Tesla, Inc.', type: 'stock', currency_code: 'USD' },
      { symbol: 'BTC', name: 'Bitcoin', type: 'crypto', currency_code: 'USD' },
      { symbol: 'VGS', name: 'Vanguard Intl Shares ETF', type: 'mf_etf', currency_code: 'AUD' },
    ]

    const securityMap: Record<string, string> = {}
    for (const sec of securityConfigs) {
      const created = await securitiesRepo.create(sec as any)
      if (created) securityMap[sec.symbol] = created.id
    }

    // Add some prices
    const today = new Date().toISOString().split('T')[0]
    if (securityMap['AAPL']) await securitiesRepo.addPriceSnapshot(securityMap['AAPL'], '190.50', today)
    if (securityMap['BTC']) await securitiesRepo.addPriceSnapshot(securityMap['BTC'], '68000.00', today)

    return securityMap
  }

  async function seedInvestmentTransactions(accountMap: Record<string, string>, securityMap: Record<string, string>) {
    const brokerageId = accountMap['Brokerage (USD)']
    if (!brokerageId) return

    const threeMonthsAgo = new Date()
    threeMonthsAgo.setMonth(threeMonthsAgo.getMonth() - 3)
    const dateStr = threeMonthsAgo.toISOString().split('T')[0]

    if (securityMap['AAPL']) {
      await investmentRepo.create({
        account_id: brokerageId,
        security_id: securityMap['AAPL'],
        type: 'buy',
        occurred_on: dateStr,
        units: 10,
        price: '175.00',
        amount: '-1750.00',
        commission: '5.00',
        notes: 'Initial Apple position'
      })
    }

    if (securityMap['BTC']) {
      await investmentRepo.create({
        account_id: brokerageId,
        security_id: securityMap['BTC'],
        type: 'buy',
        occurred_on: dateStr,
        units: 0.05,
        price: '42000.00',
        amount: '-2100.00',
        commission: '0.00',
        notes: 'Bitcoin long term'
      })
    }
  }

  async function seedTransactions(accountMap: Record<string, string>) {
    const now = new Date()
    const monthsToSeed = 6
    const transactionsToInsert: any[] = []

    for (let m = 0; m < monthsToSeed; m++) {
      const monthDate = new Date()
      monthDate.setMonth(now.getMonth() - m)
      const yearMonth = monthDate.toISOString().substring(0, 7)

      const checkingId = accountMap['Everyday Checking']
      const creditId = accountMap['Platinum Credit Card']
      const savingsId = accountMap['High Interest Savings']

      if (checkingId) {
        transactionsToInsert.push(
          createMockTxn(checkingId, 'income', 'Salary', '5500.00', `${yearMonth}-01`, 'cat-inc-001', 'Monthly Pay'),
          // Mortgage Repayment
          {
            id: uuidv4(), 
            account_id: checkingId, 
            type: 'loan_payment', 
            status: 'posted', 
            amount: '-3692.68', 
            currency_code: 'AUD',
            occurred_on: `${yearMonth}-02`, 
            description: 'Mortgage Repayment', 
            merchant_name: 'Big Bank Mortgage',
            category_id: 'cat-fin-repayment', 
            transfer_group_id: '__MORTGAGE_' + yearMonth,
            created_at: new Date().toISOString(), 
            updated_at: new Date().toISOString()
          },
          createMockTxn(checkingId, 'expense', 'Origin Energy', '-145.20', `${yearMonth}-10`, 'cat-utl-001'),
          createMockTxn(checkingId, 'expense', 'Telstra', '-89.00', `${yearMonth}-12`, 'cat-utl-004')
        )

        // Add the other side of the mortgage payment to the Home Loan account
        const loanId = accountMap['Home Loan']
        if (loanId) {
          transactionsToInsert.push({
            id: uuidv4(), 
            account_id: loanId, 
            type: 'loan_payment', 
            status: 'posted', 
            amount: '3692.68', // Positive reduces the liability
            currency_code: 'AUD',
            occurred_on: `${yearMonth}-02`, 
            description: 'Mortgage Payment Received', 
            merchant_name: 'Big Bank Mortgage',
            category_id: 'cat-fin-repayment', 
            transfer_group_id: '__MORTGAGE_' + yearMonth,
            created_at: new Date().toISOString(), 
            updated_at: new Date().toISOString()
          })

          // Add Monthy Interest Charge to the Home Loan (approximately $3,125 balance * rate)
          transactionsToInsert.push(
            createMockTxn(loanId, 'expense', 'Interest Charge', '-3125.00', `${yearMonth}-01`, 'cat-fin-interest', 'Monthly interest accrual')
          )
        }

        // Weekly Groceries
        for (let w = 1; w <= 4; w++) {
          const day = 7 * w
          const dayStr = day < 10 ? `0${day}` : `${day}`
          transactionsToInsert.push(
            createMockTxn(checkingId, 'expense', 'Woolworths', `-${(120 + Math.random() * 50).toFixed(2)}`, `${yearMonth}-${dayStr}`, 'cat-groc-000')
          )
        }
      }

      if (creditId) {
        for (let w = 1; w <= 4; w++) {
          const day = 7 * w
          const dayStr = day < 10 ? `0${day}` : `${day}`
          transactionsToInsert.push(
            createMockTxn(creditId, 'expense', 'Uber Eats', `-${(35 + Math.random() * 20).toFixed(2)}`, `${yearMonth}-${dayStr}`, 'cat-din-000')
          )
        }
        transactionsToInsert.push(
          createMockTxn(creditId, 'expense', 'Netflix', '-18.99', `${yearMonth}-05`, 'cat-ent-001'),
          createMockTxn(creditId, 'expense', 'Spotify', '-11.99', `${yearMonth}-05`, 'cat-ent-001'),
          createMockTxn(creditId, 'expense', 'Amazon', '-124.50', `${yearMonth}-20`, 'cat-shp-000')
        )
      }

      // Monthly Transfer
      if (checkingId && savingsId) {
        const transferGroupId = uuidv4()
        const tDate = `${yearMonth}-25`
        transactionsToInsert.push({
          id: uuidv4(), account_id: checkingId, type: 'transfer', status: 'posted', amount: '-500.00', currency_code: 'AUD',
          occurred_on: tDate, description: 'To Savings', transfer_group_id: transferGroupId, created_at: new Date().toISOString(), updated_at: new Date().toISOString()
        })
        transactionsToInsert.push({
          id: uuidv4(), account_id: savingsId, type: 'transfer', status: 'posted', amount: '500.00', currency_code: 'AUD',
          occurred_on: tDate, description: 'From Checking', transfer_group_id: transferGroupId, created_at: new Date().toISOString(), updated_at: new Date().toISOString()
        })
      }

      // Property Appreciation (Adjustment)
      const propertyId = accountMap['Primary Residence']
      if (propertyId && m % 3 === 0) { // Every 3 months
        transactionsToInsert.push(
          createMockTxn(propertyId, 'adjustment', 'Market Valuation', '25000.00', `${yearMonth}-15`, undefined, 'Quarterly appraisal')
        )
      }
    }

    await transactionsRepo.bulkCreate(transactionsToInsert)
  }

  async function seedAutomationRules() {
    await rulesRepo.create({
      name: 'Woolworths -> Groceries',
      priority: 10,
      conditions: [{ field: 'description', type: 'contains', value: 'Woolworths' }],
      action_category_id: 'cat-groc-000',
      apply_to_existing: true
    })
    await rulesRepo.create({
      name: 'Netflix -> Entertainment',
      priority: 5,
      conditions: [{ field: 'description', type: 'contains', value: 'Netflix' }],
      action_category_id: 'cat-ent-001',
      apply_to_existing: true
    })
  }

  async function seedBudgets() {
    const thisMonth = new Date().toISOString().substring(0, 7)
    await budgetsRepo.upsert('cat-groc-000', thisMonth, '700.00')
    await budgetsRepo.upsert('cat-din-000', thisMonth, '400.00')
    await budgetsRepo.upsert('cat-fin-repayment', thisMonth, '3700.00')
    await budgetsRepo.upsert('cat-trn-000', thisMonth, '200.00')
  }

  function createMockTxn(accountId: string, type: string, merchant: string, amount: string, date: string, categoryId?: string, notes?: string) {
    return {
      id: uuidv4(),
      account_id: accountId,
      type,
      status: 'posted',
      amount,
      currency_code: 'AUD',
      occurred_on: date,
      merchant_name: merchant,
      description: merchant,
      category_id: categoryId || null,
      notes: notes || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      tags: null,
      transfer_group_id: null,
      external_ref: null,
      import_batch_id: null,
      hash: null
    }
  }

  return { seedDemoData, wipeAllData, seedStandardCategories }
}
