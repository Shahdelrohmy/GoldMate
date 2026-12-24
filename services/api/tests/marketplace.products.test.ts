import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import type { MarketplaceRepo, PublicShopRow } from '../src/db/marketplace.js'
import type { OfferRow } from '../src/db/offers.js'
import type { ProductRow } from '../src/db/products.js'
import { bestRunningOffer } from '../src/domain/offers.js'
import type { TokenVerifier } from '../src/services/auth.js'
import { shopImagePath } from '../src/services/imagePath.js'

// Marketplace: products of all shops, best sellers, offers, search.

const verifyToken: TokenVerifier = async (token) => (token === 'user' ? { id: 'u', role: 'individual' } : null)
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
const shop = (n: number, name: string, value: number): PublicShopRow => ({
  id: id(n), name, address: `Street ${n}, Cairo`, phone: '01000000000', latitude: null, longitude: null,
  premium_type: 'per_gram', premium_value: value,
})
const product = (n: number, tenant: number, name: string, extra: Partial<ProductRow> = {}) => ({
  id: `10000000-0000-4000-8000-00000000000${n}`, tenant_id: id(tenant), name, piece_type: 'coin' as const,
  karat: 21 as const, weight_g: 8, image_path: null, image_url: null, created_at: `2026-12-0${n}T00:00:00Z`, ...extra,
})
const offer = (n: number, value: number, ends_at = '2100-01-01T00:00:00Z'): OfferRow => ({
  id: `20000000-0000-4000-8000-00000000000${n}`, title: `Offer ${n}`, premium_type: 'per_gram', premium_value: value,
  starts_at: '2000-01-01T00:00:00Z', ends_at, image_path: 'x/o.jpg', image_url: 'https://img.test/x/o.jpg',
})

function setup() {
  const shops = [shop(1, 'Al Nour Gold', 5000), shop(2, 'Cairo Jewels', 4000)]
  const products = [
    product(1, 1, 'Gold Coin 8g', { image_path: 'a/1.jpg', image_url: 'https://img.test/a/1.jpg' }),
    product(2, 1, 'Ring 5g', { piece_type: 'jewelry', karat: 18, weight_g: 5 }),
    product(3, 2, 'Gold Bar 10g', { piece_type: 'bar', karat: 24, weight_g: 10 }),
  ]
  const sales = new Map([[products[1]!.id, 7], [products[2]!.id, 2]])
  const market: MarketplaceRepo = {
    approvedShops: async () => shops,
    offers: async () => new Map([[id(1), [offer(1, 3000), offer(2, 2000), offer(3, 1000, '2001-01-01T00:00:00Z')]]]),
    salesCounts: async () => sales,
    ratings: async () => new Map([[id(1), [5, 5]]]),
    findProduct: async () => null,
    readSetting: async (key) => (key === 'deal_threshold_pct' ? 10 : 5),
  }
  const app = createApp({
    verifyToken,
    marketplaceRepo: market,
    productsRepo: {
      list: async () => [], listMany: async () => products, insert: async () => { throw new Error('x') },
      update: async () => null, remove: async () => false,
    },
    readPrice: async () => ({ fetched_at: '2026-12-17T10:00:00Z', gram_price_piasters: { '24': 600_000, '21': 525_000, '18': 450_000 } }),
  })
  return (path: string, token = 'user') => request(app).get(`/marketplace${path}`).set('Authorization', `Bearer ${token}`)
}

describe('GET /marketplace/products', () => {
  it('401 without a token', async () => {
    expect((await setup()('/products', 'none')).status).toBe(401)
  })

  it('best selling first by default, with shop, image and live price', async () => {
    const res = await setup()('/products')
    expect(res.status).toBe(200)
    expect(res.body.map((p: { name: string }) => p.name)).toEqual(['Ring 5g', 'Gold Bar 10g', 'Gold Coin 8g'])
    const coin = res.body[2]
    expect(coin).toMatchObject({ image_url: 'https://img.test/a/1.jpg', sales_count: 0, is_estimate: true })
    expect(coin.shop).toMatchObject({ id: id(1), name: 'Al Nour Gold', has_offer: true, offer_title: 'Offer 2' })
    expect(coin.price_piasters).toBeGreaterThan(0)
    expect(JSON.stringify(res.body)).not.toMatch(/image_path|tenant_id|created_at/)
  })

  it('searches by product or shop name, ignoring case', async () => {
    expect((await setup()('/products?q=BAR')).body).toHaveLength(1)
    expect((await setup()('/products?q=cairo%20jewels')).body.map((p: { name: string }) => p.name)).toEqual(['Gold Bar 10g'])
    expect((await setup()('/products?q=nothing')).body).toEqual([])
  })

  it('filters and sorts', async () => {
    expect((await setup()('/products?piece_type=bar')).body).toHaveLength(1)
    expect((await setup()('/products?karat=18')).body).toHaveLength(1)
    const asc = (await setup()('/products?sort=price_asc')).body.map((p: { price_piasters: number }) => p.price_piasters)
    expect(asc).toEqual([...asc].sort((a, b) => a - b))
    expect((await setup()('/products?sort=newest')).body[0].name).toBe('Gold Bar 10g')
    expect((await setup()('/products?limit=1')).body).toHaveLength(1)
  })

  it('400 for a bad sort or limit', async () => {
    expect((await setup()('/products?sort=cheap')).status).toBe(400)
    expect((await setup()('/products?limit=0')).status).toBe(400)
    expect((await setup()('/products?limit=101')).status).toBe(400)
  })
})

describe('GET /marketplace/offers', () => {
  it('lists every running offer (not finished ones), biggest saving first, with the shop', async () => {
    const res = await setup()('/offers')
    expect(res.status).toBe(200)
    expect(res.body.map((o: { title: string }) => o.title)).toEqual(['Offer 2', 'Offer 1'])
    expect(res.body[0]).toMatchObject({
      image_url: 'https://img.test/x/o.jpg', base_premium_value: 5000, discount_value: 3000,
      shop: { id: id(1), name: 'Al Nour Gold' },
    })
    expect(JSON.stringify(res.body)).not.toMatch(/image_path/)
  })
})

describe('GET /marketplace/shops?q=', () => {
  it('searches by name or address', async () => {
    expect((await setup()('/shops?q=jewels')).body.map((s: { id: string }) => s.id)).toEqual([id(2)])
    expect((await setup()('/shops?q=street%201')).body.map((s: { id: string }) => s.id)).toEqual([id(1)])
  })
  it('the offer with the lowest premium sets the shop premium', async () => {
    const shops = (await setup()('/shops')).body
    expect(shops.find((s: { id: string }) => s.id === id(1)).premium).toEqual({ type: 'per_gram', value: 2000 })
  })
})

describe('domain and image path', () => {
  it('bestRunningOffer picks the lowest running premium', () => {
    const base = { type: 'per_gram' as const, value: 5000 }
    const now = new Date('2026-12-20T00:00:00Z')
    expect(bestRunningOffer([offer(1, 3000), offer(2, 2000), offer(3, 1000, '2001-01-01T00:00:00Z')], base, now)?.premium_value).toBe(2000)
    expect(bestRunningOffer([offer(3, 1000, '2001-01-01T00:00:00Z')], base, now)).toBeNull()
    expect(bestRunningOffer([offer(1, 6000)], base, now)).toBeNull() // not lower than the base
    expect(bestRunningOffer([], base, now)).toBeNull()
  })

  it('shopImagePath only accepts a file in the owner folder', () => {
    expect(shopImagePath('u1', undefined)).toBeUndefined()
    expect(shopImagePath('u1', null)).toBeNull()
    expect(shopImagePath('u1', 'u1/a-1.PNG')).toBe('u1/a-1.PNG')
    for (const bad of ['u2/a.jpg', 'u1/a.gif', 'u1/../a.jpg', 'u1/sub/a.jpg', 'a.jpg', 'u1/.jpg', 'u1/a b.jpg']) {
      expect(() => shopImagePath('u1', bad)).toThrow()
    }
  })
})
