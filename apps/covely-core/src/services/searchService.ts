import { createAccountsRepo, Account } from '@/modules/accounts/accountsRepo'
import { createTransactionsRepo, Transaction } from '@/modules/transactions/transactionsRepo'
import { createCategoriesRepo, Category } from '@/modules/categories/categoriesRepo'
import { createSecuritiesRepo, Security } from '@/modules/wealth/securitiesRepo'

export interface SearchResults {
  accounts: Account[]
  transactions: Transaction[]
  categories: Category[]
  securities: Security[]
}

export function useSearchService() {
  const accountsRepo = createAccountsRepo()
  const transactionsRepo = createTransactionsRepo()
  const categoriesRepo = createCategoriesRepo()
  const securitiesRepo = createSecuritiesRepo()

  async function search(query: string): Promise<SearchResults> {
    const trimmed = query.trim()
    if (!trimmed || trimmed.length < 2) {
      return { accounts: [], transactions: [], categories: [], securities: [] }
    }

    const [accounts, transactions, categories, securities] = await Promise.all([
      accountsRepo.search(trimmed),
      transactionsRepo.search(trimmed),
      categoriesRepo.search(trimmed),
      securitiesRepo.search(trimmed)
    ])

    return {
      accounts,
      transactions,
      categories,
      securities
    }
  }

  return { search }
}
