import { fetch } from '@tauri-apps/plugin-http'

export interface YahooPriceData {
  symbol: string
  price: string
  currency: string
}

/**
 * Fetches the latest market price for a given symbol from Yahoo Finance.
 * Uses the v8 chart endpoint which is relatively stable and bypasses CORS via Tauri.
 */
export async function fetchPriceFromYahoo(symbol: string): Promise<YahooPriceData> {
  // Yahoo suffix logic: if it's likely an Australian stock but missing .AX, we don't automatically add it
  // because the user might record US stocks too. We rely on the symbol being correct.
  
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1m&range=1d`
  
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      'User-Agent': 'Mozilla/5.0 (TauriApp/1.0)'
    }
  })

  if (!response.ok) {
    throw new Error(`Yahoo Finance error: ${response.status} ${response.statusText}`)
  }

  const data: any = await response.json()
  
  try {
    const result = data.chart.result[0]
    const meta = result.meta
    let currentPrice = meta.regularMarketPrice
    let currency = meta.currency

    // Handle minor currency units commonly returned by Yahoo Finance
    const minorCurrencyMap: Record<string, string> = {
      'GBp': 'GBP', // British Pence -> Pounds
      'ZAc': 'ZAR', // South African Cents -> Rand
      'ILa': 'ILS', // Israeli Agorot -> New Shekel
      'EUc': 'EUR', // Euro Cents -> Euro
      'IEp': 'EUR', // Irish Pence/Cents -> Euro
    }

    if (currency in minorCurrencyMap) {
      currentPrice = currentPrice / 100
      currency = minorCurrencyMap[currency]
    }

    return {
      symbol: meta.symbol,
      price: currentPrice.toFixed(4),
      currency: currency
    }
  } catch (e) {
    console.error('Failed to parse Yahoo Finance response', data)
    throw new Error(`Could not find price for symbol: ${symbol}`)
  }
}
