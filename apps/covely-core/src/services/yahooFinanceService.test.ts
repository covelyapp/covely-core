import { describe, it, expect, vi } from 'vitest'
import { fetchPriceFromYahoo } from './yahooFinanceService'

const fetchMock = vi.fn()
vi.mock('@tauri-apps/plugin-http', () => ({
  fetch: (...args: any[]) => fetchMock(...args)
}))

describe('yahooFinanceService', () => {
  it('should return regular currency normally', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        chart: {
          result: [{
            meta: {
              symbol: 'AAPL',
              regularMarketPrice: 150.5,
              currency: 'USD'
            }
          }]
        }
      })
    })

    const result = await fetchPriceFromYahoo('AAPL')
    expect(result.symbol).toBe('AAPL')
    expect(result.price).toBe('150.5000')
    expect(result.currency).toBe('USD')
  })

  it('should convert GBp to GBP by dividing by 100', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        chart: {
          result: [{
            meta: {
              symbol: 'NWG.L',
              regularMarketPrice: 186.19,
              currency: 'GBp'
            }
          }]
        }
      })
    })

    const result = await fetchPriceFromYahoo('NWG.L')
    expect(result.symbol).toBe('NWG.L')
    expect(result.price).toBe('1.8619')
    expect(result.currency).toBe('GBP')
  })

  it('should convert ZAc to ZAR by dividing by 100', async () => {
    fetchMock.mockResolvedValue({
      ok: true,
      json: async () => ({
        chart: {
          result: [{
            meta: {
              symbol: 'PRX.JO',
              regularMarketPrice: 50000,
              currency: 'ZAc'
            }
          }]
        }
      })
    })

    const result = await fetchPriceFromYahoo('PRX.JO')
    expect(result.symbol).toBe('PRX.JO')
    expect(result.price).toBe('500.0000')
    expect(result.currency).toBe('ZAR')
  })

  it('should handle API errors', async () => {
    fetchMock.mockResolvedValue({
      ok: false,
      status: 404,
      statusText: 'Not Found'
    })

    await expect(fetchPriceFromYahoo('INVALID')).rejects.toThrow('Yahoo Finance error: 404 Not Found')
  })
})
