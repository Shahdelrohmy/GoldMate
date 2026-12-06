import { describe, expect, it, vi } from 'vitest'
import { loadEnv } from '../src/config/env.js'
import { DEFAULT_FX_URL, DEFAULT_GOLD_URL, fetchPrices, type FetchFn } from '../src/services/priceFetcher.js'

const goldBody = { currency: 'USD', symbol: 'XAU', price: 3618.1, updatedAt: '2026-11-27T16:17:20Z' }
const fxBody = { date: '2026-11-27', base: 'USD', quote: 'EGP', rate: 54.693 }

function recordingFetch() {
  const urls: string[] = []
  const fetchFn = vi.fn(async (url: unknown) => {
    urls.push(String(url))
    const body = String(url).includes('gold') ? goldBody : fxBody
    return new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } })
  }) as unknown as FetchFn

  return { fetchFn, urls }
}

describe('price source URLs', () => {
  it('uses the URLs it is given', async () => {
    const { fetchFn, urls } = recordingFetch()

    await fetchPrices({ fetchFn, goldUrl: 'https://my-gold.example/xau', fxUrl: 'https://my-fx.example/usd-egp' })

    expect([...urls].sort()).toEqual(['https://my-fx.example/usd-egp', 'https://my-gold.example/xau'])
  })

  it('uses the default URLs when none are given', async () => {
    const { fetchFn, urls } = recordingFetch()

    await fetchPrices({ fetchFn })

    expect([...urls].sort()).toEqual([DEFAULT_FX_URL, DEFAULT_GOLD_URL].sort())
  })
})

describe('GOLD_PRICE_API_URL and FX_API_URL in the environment', () => {
  const base = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SECRET_KEY: 'x' }

  it('empty (like .env.example) or missing means "use the default"', () => {
    const env = loadEnv({ ...base, GOLD_PRICE_API_URL: '', FX_API_URL: '' })

    expect(env.goldPriceApiUrl).toBeUndefined()
    expect(env.fxApiUrl).toBeUndefined()
    expect(loadEnv(base).goldPriceApiUrl).toBeUndefined()
  })

  it('a real URL is passed through', () => {
    const env = loadEnv({ ...base, GOLD_PRICE_API_URL: 'https://my-gold.example/xau', FX_API_URL: 'https://my-fx.example/usd-egp' })

    expect(env.goldPriceApiUrl).toBe('https://my-gold.example/xau')
    expect(env.fxApiUrl).toBe('https://my-fx.example/usd-egp')
  })

  it('a value that is not a URL stops the server instead of being guessed', () => {
    expect(() => loadEnv({ ...base, GOLD_PRICE_API_URL: 'not a url' })).toThrow(/GOLD_PRICE_API_URL/)
  })
})