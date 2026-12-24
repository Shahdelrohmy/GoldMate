import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import type { DashboardRepo } from '../src/db/dashboard.js'
import type { OfferRow } from '../src/db/offers.js'
import type { ReviewRow } from '../src/db/reviews.js'
import { cairoDay, salesDashboard, type DashboardInvoice } from '../src/domain/dashboard.js'
import type { TokenVerifier } from '../src/services/auth.js'
import { fakeShopsRepo, shopRow } from './helpers/fakeShopsRepo.js'

// B8: GET /shops/me/dashboard. All numbers below were added up by hand.

const NOW = new Date('2026-12-18T10:00:00Z') // 12:00 in Cairo (UTC+2)
const P1 = '11111111-1111-4111-8111-111111111111'
const P2 = '22222222-2222-4222-8222-222222222222'
const OWNER = '00000000-0000-4000-8000-00000000000a'
const OTHER_OWNER = '00000000-0000-4000-8000-00000000000c'
const CUSTOMER = '00000000-0000-4000-8000-00000000000b'

let n = 0
function invoice(o: Partial<DashboardInvoice>): DashboardInvoice {
  n++
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    piece_type: 'coin',
    karat: 21,
    weight_g: 1,
    price_piasters: 100,
    product_id: null,
    created_at: `2026-12-01T00:00:${String(n).padStart(2, '0')}Z`,
    expires_at: '2026-12-01T00:10:00Z',
    used_at: null,
    ...o,
  }
}

const INVOICES: DashboardInvoice[] = [
  invoice({ piece_type: 'coin', karat: 21, weight_g: 8, price_piasters: 4_000_000, product_id: P1, used_at: '2026-12-18T08:00:00Z' }), // today
  invoice({ piece_type: 'bar', karat: 24, weight_g: 10.5, price_piasters: 7_000_000, product_id: P1, used_at: '2026-12-18T09:00:00Z' }), // today
  invoice({ piece_type: 'jewelry', karat: 18, weight_g: 5.25, price_piasters: 2_000_000, product_id: P2, used_at: '2026-12-05T10:00:00Z' }), // this month
  invoice({ piece_type: 'coin', karat: 21, weight_g: 8, price_piasters: 4_100_000, used_at: '2026-11-30T22:30:00Z' }), // 00:30 on 1 Dec in Cairo: this month, not today
  invoice({ piece_type: 'coin', karat: 21, weight_g: 1, price_piasters: 500_000, used_at: '2026-11-29T10:00:00Z' }), // last month
  invoice({ expires_at: '2026-12-18T10:05:00Z' }), // not scanned yet, still valid
  invoice({ expires_at: '2026-12-18T09:00:00Z' }), // not scanned, expired
  invoice({ piece_type: 'coin', karat: 24, weight_g: 1, price_piasters: 100_000, used_at: '2026-12-17T22:00:00Z' }), // 00:00 on 18 Dec in Cairo: today
]

describe('salesDashboard', () => {
  const names = new Map([[P1, 'Coin 8g'], [P2, 'Ring']])
  const result = salesDashboard(INVOICES, names, NOW)

  it('adds up today, this month and all time by Cairo day', () => {
    expect(result.today).toEqual({ count: 3, weight_g: 19.5, amount_piasters: 11_100_000 })
    expect(result.month).toEqual({ count: 5, weight_g: 32.75, amount_piasters: 17_200_000 })
    expect(result.all_time).toEqual({ count: 6, weight_g: 33.75, amount_piasters: 17_700_000 })
  })

  it('splits all time by piece type and karat, with every key present', () => {
    expect(result.by_piece_type).toEqual({
      coin: { count: 4, weight_g: 18, amount_piasters: 8_700_000 },
      bar: { count: 1, weight_g: 10.5, amount_piasters: 7_000_000 },
      jewelry: { count: 1, weight_g: 5.25, amount_piasters: 2_000_000 },
    })
    expect(result.by_karat).toEqual({
      '24': { count: 2, weight_g: 11.5, amount_piasters: 7_100_000 },
      '21': { count: 3, weight_g: 17, amount_piasters: 8_600_000 },
      '18': { count: 1, weight_g: 5.25, amount_piasters: 2_000_000 },
    })
  })

  it('lists the most sold products, and skips a deleted one', () => {
    expect(result.top_products).toEqual([
      { product_id: P1, name: 'Coin 8g', count: 2 },
      { product_id: P2, name: 'Ring', count: 1 },
    ])
    expect(salesDashboard(INVOICES, new Map([[P1, 'Coin 8g']]), NOW).top_products).toEqual([{ product_id: P1, name: 'Coin 8g', count: 2 }])
  })

  it('counts only valid unscanned invoices as unredeemed', () => {
    expect(result.unredeemed_count).toBe(1)
  })

  it('shows the newest 10 invoices with their status', () => {
    expect(result.recent_invoices).toHaveLength(8)
    expect(result.recent_invoices.map((i) => i.status)).toEqual(['redeemed', 'expired', 'pending', 'redeemed', 'redeemed', 'redeemed', 'redeemed', 'redeemed'])
  })

  it('is all zeros with no invoices', () => {
    const empty = salesDashboard([], new Map(), NOW)
    expect(empty.all_time).toEqual({ count: 0, weight_g: 0, amount_piasters: 0 })
    expect(empty.top_products).toEqual([])
    expect(empty.recent_invoices).toEqual([])
  })

  it('keeps 10 recent invoices at most', () => {
    expect(salesDashboard(Array.from({ length: 15 }, () => invoice({})), new Map(), NOW).recent_invoices).toHaveLength(10)
  })

  it('does not drift when adding decimal weights', () => {
    const three = [0.1, 0.2, 0.3].map((weight_g) => invoice({ weight_g, used_at: '2026-12-18T08:00:00Z' }))
    expect(salesDashboard(three, new Map(), NOW).today.weight_g).toBe(0.6)
  })

  it('cairoDay follows Cairo time', () => {
    expect(cairoDay('2026-12-17T21:59:59Z')).toBe('2026-12-17')
    expect(cairoDay('2026-12-17T22:00:00Z')).toBe('2026-12-18')
  })
})

describe('GET /shops/me/dashboard', () => {
  const verifyToken: TokenVerifier = async (token) => {
    if (token === 'shop') return { id: OWNER, role: 'shop' }
    if (token === 'other') return { id: OTHER_OWNER, role: 'shop' }
    if (token === 'customer') return { id: CUSTOMER, role: 'individual' }
    return null
  }

  function setup(options: { status?: 'approved' | 'pending'; offer?: OfferRow | null } = {}) {
    const mine = shopRow(OWNER, { status: options.status ?? 'approved', premium_type: 'per_gram', premium_value: 5000 })
    const theirs = shopRow(OTHER_OWNER, { status: 'approved' })
    const asked: string[] = []
    const dashboard: DashboardRepo = {
      async invoices(tenantId) {
        asked.push(tenantId)
        return tenantId === mine.id ? INVOICES : [invoice({ used_at: '2026-12-18T08:00:00Z', price_piasters: 999 })]
      },
    }
    const review = (rating: number): ReviewRow => ({ id: String(rating), user_id: CUSTOMER, rating, comment: 'secret', reply: null, replied_at: null, created_at: '2026-12-01T00:00:00Z' })
    const app = createApp({
      verifyToken,
      shopsRepo: fakeShopsRepo([mine, theirs]).repo,
      dashboardRepo: dashboard,
      productsRepo: {
        async list() { return [{ id: P1, name: 'Coin 8g', piece_type: 'coin', karat: 21, weight_g: 8, image_path: null, image_url: null }] },
        async listMany() { return [] },
        async insert() { throw new Error('unused') },
        async update() { return null },
        async remove() { return false },
      },
      offersRepo: {
        async list() { return options.offer ? [options.offer] : [] },
        async insert() { throw new Error('unused') },
        async remove() { return false },
      },
      reviewsRepo: {
        async list() { return [review(5), review(1)] },
        async readSetting(key: string) { return ({ rating_prior_mean: 3.5, rating_prior_weight: 5, low_star_weight: 2 } as Record<string, number>)[key] ?? null },
      } as never,
    })
    const get = (token: string) => request(app).get('/shops/me/dashboard').set('Authorization', `Bearer ${token}`)
    return { get, asked, mine, theirs }
  }

  it('200 with the contract fields, the rating and no customer data', async () => {
    const { get } = setup()
    const res = await get('shop')

    expect(res.status).toBe(200)
    expect(Object.keys(res.body).sort()).toEqual(
      ['active_offer', 'all_time', 'by_karat', 'by_piece_type', 'month', 'rating', 'recent_invoices', 'reviews_count', 'today', 'top_products', 'unredeemed_count'],
    )
    expect(res.body.reviews_count).toBe(2)
    // (5 x 3.5 + 5 x 1 + 2 x 1) / (5 + 1 + 2) = 24.5 / 8 = 3.0625, rounded to 3.06
    expect(res.body.rating).toBe(3.06)
    expect(res.body.active_offer).toBeNull()
    expect(JSON.stringify(res.body)).not.toMatch(/used_by|user_id|token|secret/)
  })

  it('shows a running offer and ignores a finished one', async () => {
    const offer = (ends_at: string): OfferRow => ({ id: 'o', title: 'Weekend', premium_type: 'per_gram', premium_value: 3000, starts_at: '2000-01-01T00:00:00Z', ends_at, image_path: null, image_url: null })
    expect((await setup({ offer: offer('2999-01-01T00:00:00Z') }).get('shop')).body.active_offer).toMatchObject({ title: 'Weekend', active: true })
    expect((await setup({ offer: offer('2001-01-01T00:00:00Z') }).get('shop')).body.active_offer).toBeNull()
  })

  it('reads only the invoices of the caller shop', async () => {
    const a = setup()
    await a.get('shop')
    expect(a.asked).toEqual([a.mine.id])
    const b = setup()
    const res = await b.get('other')
    expect(b.asked).toEqual([b.theirs.id])
    expect(res.body.all_time.amount_piasters).toBe(999)
  })

  it('401 without a user, 403 for a customer and for a shop that is not approved', async () => {
    expect((await setup().get('nobody')).status).toBe(401)
    expect((await setup().get('customer')).status).toBe(403)
    expect((await setup({ status: 'pending' }).get('shop')).status).toBe(403)
  })
})
