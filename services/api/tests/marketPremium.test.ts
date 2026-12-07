import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createApp } from '../src/app.js'
import type { VaultRepo } from '../src/db/vault.js'
import { parsePremiumPct } from '../src/services/marketPremium.js'
import { withSettings } from './helpers/withSettings.js'

const verifyToken = async (token: string) => (token === 't' ? { id: 'u1', role: 'individual' as const } : null)

// 3650 USD per ounce x 54.693 EGP per USD = 641823 piasters per gram of 24K without a premium.
// With 3.34%: 663260. 21K = 663260 x 21 / 24 = 580352.5, rounded to 580353.
const PRICE_ROW = { fetched_at: '2026-12-07T10:00:00.000Z', ounce_usd: 3650, usd_egp: 54.693, source: 'api' }

function priceClient() {
  const builder: Record<string, unknown> = {}
  builder.select = () => builder
  builder.order = () => builder
  builder.limit = () => builder
  builder.maybeSingle = async () => ({ data: PRICE_ROW, error: null })
  return { from: () => builder } as unknown as SupabaseClient
}

function latest(premium: unknown) {
  const client = withSettings(priceClient(), premium === undefined ? {} : { local_market_premium_pct: premium })
  return request(createApp({ verifyToken, supabase: client })).get('/prices/latest').set('Authorization', 'Bearer t')
}

function buySell(premium: unknown) {
  const vaultRepo = {
    latestPrice: async () => ({ ounceUsd: 3650, usdEgp: 54.693 }),
    setting: async (key: string) => (key === 'local_market_premium_pct' ? premium : 3000),
  } as unknown as VaultRepo
  return request(createApp({ verifyToken, vaultRepo })).post('/calculators/buy-sell').set('Authorization', 'Bearer t').send({ weight_g: 10, karat: 24 })
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('parsePremiumPct', () => {
  it('a missing setting is no premium', () => {
    expect(parsePremiumPct(null)).toBe(0)
    expect(parsePremiumPct(undefined)).toBe(0)
  })

  it.each([[0], [3.34], [50]])('accepts %j', (v) => expect(parsePremiumPct(v)).toBe(v))

  it.each([['3.34'], [-1], [50.01], [334], [Number.NaN], [{}]])('500 for %j (never guessed)', (v) => {
    expect(() => parsePremiumPct(v)).toThrow(/Something went wrong/)
  })
})

describe('the local market premium in the API', () => {
  it('GET /prices/latest: no setting means the pure international price', async () => {
    const res = await latest(undefined)

    expect(res.status).toBe(200)
    expect(res.body.gram_price_piasters['24']).toBe(641823)
  })

  it('GET /prices/latest: 3.34% gives the local market price for every karat', async () => {
    const res = await latest(3.34)

    expect(res.body.gram_price_piasters).toEqual({ '24': 663260, '21': 580353, '18': 497445 })
    expect(res.body.ounce_usd).toBe(3650)
  })

  it('POST /calculators/buy-sell uses the same premium', async () => {
    const res = await buySell(3.34)

    expect(res.status).toBe(200)
    expect(res.body.gram_price_piasters).toBe(663260)
    expect(res.body.gold_value_piasters).toBe(6632600)
  })

  it('500 when the premium setting is broken', async () => {
    expect((await buySell('3.34')).status).toBe(500)
    expect((await latest(334)).status).toBe(500)
  })
})
