import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import type { PublicShopRow } from '../src/db/marketplace.js'
import type { OfferRow } from '../src/db/offers.js'
import { comparePremium, distanceKm, median } from '../src/domain/marketplace.js'
import type { TokenVerifier } from '../src/services/auth.js'

// F-24: marketplace.

const verifyToken: TokenVerifier = async (token) => (token === 'user' ? { id: 'u', role: 'individual' } : null)
const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`
const PRODUCT = id(9)

const shop = (n: number, value: number | null, latitude: number | null = 30): PublicShopRow => ({
  id: id(n),
  name: `Shop ${n}`,
  address: 'Cairo',
  phone: '01000000000',
  latitude,
  longitude: latitude === null ? null : 31,
  premium_type: value === null ? null : 'per_gram',
  premium_value: value,
})

// per_gram premiums 4000, 5000, 6000: median 5000. Shop 4 has no premium and no location.
const SHOPS = [shop(1, 6000, 30), shop(2, 5000, 30.1), shop(3, 4000, 30.2), shop(4, null, null)]

function setup(options: { shops?: PublicShopRow[]; offers?: [string, OfferRow[]][]; noPrice?: boolean } = {}) {
  const product = { id: PRODUCT, name: 'Coin', piece_type: 'coin' as const, karat: 21 as const, weight_g: 8, image_path: null, image_url: null }
  const app = createApp({
    verifyToken,
    marketplaceRepo: {
      approvedShops: async () => options.shops ?? SHOPS,
      offers: async () => new Map(options.offers ?? []),
      salesCounts: async () => new Map(),
      ratings: async () => new Map(),
      findProduct: async (wanted) => (wanted === PRODUCT ? { ...product, tenant_id: id(1) } : null),
      readSetting: async (key) => (key === 'deal_threshold_pct' ? 10 : 5),
    },
    productsRepo: {
      list: async () => [product],
      listMany: async () => [],
      insert: async () => product,
      update: async () => null,
      remove: async () => false,
    },
    readPrice: async () => {
      if (options.noPrice) {
        const { AppError } = await import('../src/middleware/error.js')
        throw new AppError(404, 'price_unavailable', 'No price data available')
      }
      return { fetched_at: '2026-12-17T10:00:00Z', gram_price_piasters: { '24': 600_000, '21': 525_000, '18': 450_000 } }
    },
  })
  return (path: string, token = 'user') =>
    request(app).get(`/marketplace${path}`).set('Authorization', `Bearer ${token}`)
}

const ids = (body: { id: string }[]) => body.map((s) => s.id)

describe('domain', () => {
  it('distance: one degree of latitude is 111.2 km', () => {
    expect(distanceKm({ latitude: 30, longitude: 31 }, { latitude: 31, longitude: 31 })).toBe(111.2)
    expect(distanceKm({ latitude: 30, longitude: 31 }, { latitude: 30, longitude: 31 })).toBe(0)
  })
  it('median of odd and even lists', () => {
    expect(median([6, 4, 5])).toBe(5)
    expect(median([1, 2, 3, 10])).toBe(2.5)
  })
  it.each([
    [89, 'below', true],
    [90, 'below', false], // exactly 10% below is not "more than"
    [95, 'at', false],
    [105, 'at', false],
    [106, 'above', false],
  ] as const)('%d against median 100', (value, label, isStrongDeal) => {
    expect(comparePremium(value, [value, 100, 100], 5, 10)).toEqual({ label, isStrongDeal })
  })
  it('needs 3 shops', () => {
    expect(comparePremium(1, [1, 100], 5, 10)).toEqual({ label: 'not_enough_data', isStrongDeal: false })
  })
})

describe('GET /marketplace/shops', () => {
  it('returns public fields only, with comparison and deal', async () => {
    const res = await setup()('/shops?lat=30&lng=31')

    expect(res.status).toBe(200)
    expect(ids(res.body)).toEqual([id(1), id(2), id(3), id(4)])
    expect(res.body[2]).toEqual({
      id: id(3),
      name: 'Shop 3',
      address: 'Cairo',
      phone: '01000000000',
      latitude: 30.2,
      longitude: 31,
      distance_km: 22.2,
      premium: { type: 'per_gram', value: 4000 },
      comparison: { label: 'below', based_on_shops: 3 },
      is_strong_deal: true,
      active_offer: null,
      rating: null,
      reviews_count: 0,
      price_for_weight_piasters: null,
    })
    expect(res.body[3]).toMatchObject({ distance_km: null, premium: null })
  })

  it('distance is null without a location', async () => {
    const res = await setup()('/shops')
    expect(res.body.map((s: { distance_km: null }) => s.distance_km)).toEqual([null, null, null, null])
  })

  it('a running offer changes the premium, the comparison and price_for_weight', async () => {
    const offer: OfferRow = {
      id: 'o',
      title: 'Sale',
      premium_type: 'per_gram',
      premium_value: 1000,
      starts_at: '2000-01-01T00:00:00Z',
      ends_at: '2100-01-01T00:00:00Z',
      image_path: null,
      image_url: null,
    }
    const res = await setup({ offers: [[id(1), [offer]]] })('/shops?sort=price_for_weight&karat=21&weight_g=8')

    // 8 g of 21K = 4200000 of gold, plus 8 x premium per gram.
    expect(ids(res.body)).toEqual([id(1), id(3), id(2), id(4)])
    expect(res.body.map((s: { price_for_weight_piasters: number }) => s.price_for_weight_piasters)).toEqual([
      4_208_000, 4_232_000, 4_240_000, null,
    ])
    expect(res.body[0]).toMatchObject({ active_offer: { title: 'Sale', active: true }, is_strong_deal: true })
  })

  it('lowest_premium lists only that type, lowest first', async () => {
    expect(ids((await setup()('/shops?sort=lowest_premium&premium_type=per_gram')).body)).toEqual([id(3), id(2), id(1)])
  })

  it.each([
    '/shops?lat=30',
    '/shops?lat=&lng=',
    '/shops?lat=100&lng=31',
    '/shops?sort=cheap',
    '/shops?sort=lowest_premium',
    '/shops?sort=price_for_weight&karat=21',
    '/shops?karat=22',
  ])('400 for %s', async (path) => {
    const res = await setup()(path)
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('validation_failed')
  })

  it('401 without a valid token', async () => {
    expect((await setup()('/shops', 'bad')).status).toBe(401)
  })
})

describe('other marketplace endpoints', () => {
  it('deals: only strong deals and running offers', async () => {
    expect(ids((await setup()('/deals')).body)).toEqual([id(3)])
  })

  it('one shop has its price board, or null without a price', async () => {
    const res = await setup()(`/shops/${id(1)}`)
    expect(res.body.price_board.shop_gram_price_piasters).toEqual({ '24': 606_000, '21': 531_000, '18': 456_000 })
    expect((await setup({ noPrice: true })(`/shops/${id(1)}`)).body.price_board).toBeNull()
  })

  it('shop products and one product use the catalog price', async () => {
    const send = setup()
    expect((await send(`/shops/${id(1)}/products`)).body[0].price_piasters).toBe(4_248_000)
    const one = await send(`/products/${PRODUCT}`)
    expect(one.body).toMatchObject({ price_piasters: 4_248_000, shop: { id: id(1) } })
  })

  it('404 for an unknown or not approved shop, and for its product', async () => {
    const send = setup({ shops: SHOPS.slice(1) }) // shop 1 is not approved
    expect((await send(`/shops/${id(1)}`)).status).toBe(404)
    expect((await send(`/shops/${id(1)}/products`)).status).toBe(404)
    expect((await send(`/products/${PRODUCT}`)).status).toBe(404)
    expect((await send('/products/abc')).status).toBe(404)
  })
})

describe('B7: price_for_weight compares final prices across premium types', () => {
  const typed = (n: number, type: 'per_piece' | 'per_gram' | 'percent', value: number): PublicShopRow => ({
    ...shop(n, value),
    premium_type: type,
  })
  const window = (premium_type: OfferRow['premium_type'], premium_value: number, ends_at: string): OfferRow => ({
    id: 'o',
    title: 'Offer',
    image_path: null,
    image_url: null,
    premium_type,
    premium_value,
    starts_at: '2000-01-01T00:00:00Z',
    ends_at,
  })

  it('sorts by the real price; a finished offer is ignored, a running one counts', async () => {
    // 8 g of 21K = 4200000 of gold.
    const shops = [
      typed(1, 'percent', 3), // 4200000 x 1.03 = 4326000
      typed(2, 'percent', 2), // running offer 1%: 4200000 x 1.01 = 4242000
      typed(3, 'per_gram', 5000), // finished offer 1000 is ignored: 4200000 + 8 x 5000 = 4240000
      typed(4, 'per_piece', 10_000), // 4200000 + 10000 = 4210000
    ]
    const offers: [string, OfferRow[]][] = [
      [id(2), [window('percent', 1, '2100-01-01T00:00:00Z')]],
      [id(3), [window('per_gram', 1000, '2026-12-01T00:00:00Z')]],
    ]
    const res = await setup({ shops, offers })('/shops?sort=price_for_weight&karat=21&weight_g=8')

    expect(res.status).toBe(200)
    expect(ids(res.body)).toEqual([id(4), id(3), id(2), id(1)])
    expect(res.body.map((s: { price_for_weight_piasters: number }) => s.price_for_weight_piasters)).toEqual([
      4_210_000, 4_240_000, 4_242_000, 4_326_000,
    ])
  })
})