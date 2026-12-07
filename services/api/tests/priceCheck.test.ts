import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app.js'
import type { PriceRange, PriceRangesRepo } from '../src/db/priceRanges.js'
import type { VaultRepo } from '../src/db/vault.js'
import { classifyMakingPct, makingPct } from '../src/domain/priceCheck.js'
import type { TokenVerifier } from '../src/services/auth.js'

const verifyToken: TokenVerifier = async (token) => (token === 't' ? { id: 'u1', role: 'individual' } : null)

// 3650 USD per ounce x 54.693 EGP per USD = 641823 piasters per gram of 24K.
// 8 g of 21K = 7 g pure gold = 4,492,761 piasters of gold. 10% of that is 449,276 piasters.
const PRICE = { ounceUsd: 3650, usdEgp: 54.693 }
const RANGE: PriceRange = { minPct: 5, maxPct: 12 }
const BODY = { piece_type: 'coin', karat: 21, weight_g: 8, total_price_piasters: 4_942_037, making_charge_piasters: 449_276 }

function setup(price: typeof PRICE | null = PRICE, range: PriceRange | null = RANGE) {
  const find = vi.fn(async () => range)
  const app = createApp({
    verifyToken,
    vaultRepo: { latestPrice: async () => price, setting: async () => null } as unknown as VaultRepo,
    priceRangesRepo: { find } as PriceRangesRepo,
  })
  const post = (body: unknown, auth = true) => {
    const req = request(app).post('/price-check')
    if (auth) req.set('Authorization', 'Bearer t')
    return req.send(body as object)
  }
  return { post, find }
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('domain/priceCheck', () => {
  it('makingPct is the making charge as a percent of the gold value, 2 decimals', () => {
    expect(makingPct(449_276, 4_492_761)).toBe(10)
    expect(makingPct(1, 3)).toBe(33.33)
  })

  it('makingPct rejects a gold value of 0 and a negative making charge', () => {
    expect(() => makingPct(10, 0)).toThrow(RangeError)
    expect(() => makingPct(-1, 100)).toThrow(RangeError)
  })

  it('classify: edges are ok, outside is high or low', () => {
    expect(classifyMakingPct(5, 5, 12)).toBe('ok')
    expect(classifyMakingPct(12, 5, 12)).toBe('ok')
    expect(classifyMakingPct(12.01, 5, 12)).toBe('high')
    expect(classifyMakingPct(4.99, 5, 12)).toBe('low')
  })
})

describe('POST /price-check', () => {
  it('needs a token', async () => {
    expect((await setup().post(BODY, false)).status).toBe(401)
  })

  it('ok: 10% is inside 5..12', async () => {
    const res = await setup().post(BODY)

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ status: 'ok', making_pct: 10, range_min_pct: 5, range_max_pct: 12 })
  })

  it('high: more than the usual maximum', async () => {
    const res = await setup().post({ ...BODY, making_charge_piasters: 1_000_000 })

    expect(res.body.status).toBe('high')
    expect(res.body.making_pct).toBe(22.26)
  })

  it('low: less than the usual minimum', async () => {
    const res = await setup().post({ ...BODY, making_charge_piasters: 100_000 })

    expect(res.body.status).toBe('low')
    expect(res.body.making_pct).toBe(2.23)
  })

  it('without making_charge it is the total price minus the gold value', async () => {
    const { making_charge_piasters: _, ...body } = BODY
    const res = await setup().post(body)

    expect(res.body.making_pct).toBe(10)
  })

  it('asks the range table with the type and the weight', async () => {
    const { post, find } = setup()
    await post(BODY)

    expect(find).toHaveBeenCalledWith('coin', 8)
  })

  it('404 no_range when there is no range for that type and weight', async () => {
    const res = await setup(PRICE, null).post(BODY)

    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('no_range')
  })

  it('404 price_unavailable when there is no gold price yet', async () => {
    const res = await setup(null).post(BODY)

    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('price_unavailable')
  })

  it('400 for jewelry types, bad karat and bad numbers', async () => {
    const { post } = setup()

    expect((await post({ ...BODY, piece_type: 'ring' })).status).toBe(400)
    expect((await post({ ...BODY, karat: 22 })).status).toBe(400)
    expect((await post({ ...BODY, weight_g: 0 })).status).toBe(400)
    expect((await post({ ...BODY, total_price_piasters: 1.5 })).status).toBe(400)
    expect((await post({ ...BODY, making_charge_piasters: -1 })).status).toBe(400)
  })
})
