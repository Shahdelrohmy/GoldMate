import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import type { OfferRow, OffersRepo } from '../src/db/offers.js'
import type { Premium } from '../src/domain/offers.js'
import { effectivePremium, shopGramPricePiasters } from '../src/domain/premium.js'
import { AppError } from '../src/middleware/error.js'
import type { TokenVerifier } from '../src/services/auth.js'
import { fakeShopsRepo, shopRow } from './helpers/fakeShopsRepo.js'

// F-19: shop premium and price board.

const OWNER = '00000000-0000-4000-8000-00000000000a'
const OTHER_OWNER = '00000000-0000-4000-8000-00000000000c'

const verifyToken: TokenVerifier = async (token) => {
  if (token === 'shop') return { id: OWNER, role: 'shop' }
  if (token === 'customer') return { id: OWNER, role: 'individual' }
  return null
}

const market = { '24': 600_000, '21': 525_000, '18': 450_000 }
const NOW = new Date('2026-12-17T10:00:00Z')
const base: Premium = { type: 'per_gram', value: 5000 }
const offer = (overrides: Partial<OfferRow> = {}): OfferRow => ({
  image_path: null,
  image_url: null,
  id: 'offer',
  title: 'Weekend',
  premium_type: 'per_gram',
  premium_value: 3000,
  starts_at: '2000-01-01T00:00:00Z',
  ends_at: '2100-01-01T00:00:00Z',
  ...overrides,
})

type Options = { status?: 'approved' | 'suspended'; premium?: Premium | null; offer?: OfferRow; noPrice?: boolean }

function setup(options: Options = {}) {
  const premium = options.premium === undefined ? base : options.premium
  const shops = fakeShopsRepo([
    shopRow(OWNER, {
      status: options.status ?? 'approved',
      premium_type: premium?.type ?? null,
      premium_value: premium?.value ?? null,
    }),
    shopRow(OTHER_OWNER, { status: 'approved' }),
  ])
  const offersRepo: OffersRepo = {
    list: async () => (options.offer ? [options.offer] : []),
    insert: async () => { throw new Error('unused') },
    remove: async () => false,
  }
  const app = createApp({
    verifyToken,
    shopsRepo: shops.repo,
    offersRepo,
    readPrice: async () => {
      if (options.noPrice) throw new AppError(404, 'price_unavailable', 'No price data available')
      return { fetched_at: NOW.toISOString(), gram_price_piasters: market }
    },
  })
  const put = (body: object, token = 'shop') =>
    request(app).put('/shops/me/premium').set('Authorization', `Bearer ${token}`).send(body)
  const board = (token = 'shop') => request(app).get('/shops/me/price-board').set('Authorization', `Bearer ${token}`)
  return { shops, put, board }
}

describe('shopGramPricePiasters (checked by hand)', () => {
  it.each([
    ['per_piece', 10_000, 525_000, 525_000],
    ['per_gram', 5000, 525_000, 530_000],
    ['percent', 2, 525_000, 535_500],
    ['percent', 2.5, 100_020, 102_521], // 102520.5 goes up
    ['percent', 0.29, 5000, 5015], // 5014.5 goes up
    ['percent', 0, 525_000, 525_000],
  ] as const)('%s %d on %d = %d', (type, value, price, expected) => {
    expect(shopGramPricePiasters(price, { type, value })).toBe(expected)
  })
})

describe('effectivePremium', () => {
  it('uses a running offer', () => {
    expect(effectivePremium(base, offer(), NOW)).toEqual({ type: 'per_gram', value: 3000 })
  })
  it.each([
    ['no offer', null],
    ['finished', offer({ ends_at: '2026-12-01T00:00:00Z' })],
    ['not started', offer({ starts_at: '2027-01-01T00:00:00Z' })],
    ['other type', offer({ premium_type: 'percent' })],
    ['not lower', offer({ premium_value: 5000 })],
  ])('keeps the base premium: %s', (_name, value) => {
    expect(effectivePremium(base, value, NOW)).toEqual(base)
  })
  it('is null without a base premium', () => {
    expect(effectivePremium(null, offer(), NOW)).toBeNull()
  })
})

describe('PUT /shops/me/premium', () => {
  it('saves the premium of my shop only and returns the Shop', async () => {
    const { put, shops } = setup({ premium: null })
    const res = await put({ type: 'percent', value: 2 })

    expect(res.status).toBe(200)
    expect(res.body.premium).toEqual({ type: 'percent', value: 2 })
    expect(res.body).not.toHaveProperty('owner_id')
    expect(shops.rows.get(OTHER_OWNER)?.premium_type).toBeNull()
  })

  it.each([
    {},
    { type: 'percentage', value: 2 },
    { type: 'percent', value: -1 },
    { type: 'percent', value: 2.555 },
    { type: 'per_gram', value: 10.5 },
    { type: 'per_piece', value: '100' },
  ])('400 for %o', async (body) => {
    const res = await setup().put(body)
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('validation_failed')
  })

  it('401 without a valid token, 403 for a customer or a suspended shop', async () => {
    expect((await setup().put(base, 'bad')).status).toBe(401)
    expect((await setup().put(base, 'customer')).status).toBe(403)
    expect((await setup({ status: 'suspended' }).put(base)).status).toBe(403)
  })
})

describe('GET /shops/me/price-board', () => {
  it('returns market and shop prices', async () => {
    const res = await setup().board()

    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      fetched_at: NOW.toISOString(),
      premium: base,
      gram_price_piasters: market,
      shop_gram_price_piasters: { '24': 605_000, '21': 530_000, '18': 455_000 },
      is_estimate: true,
    })
  })

  it('uses the running offer', async () => {
    const res = await setup({ offer: offer() }).board()
    expect(res.body.premium).toEqual({ type: 'per_gram', value: 3000 })
    expect(res.body.shop_gram_price_piasters['21']).toBe(528_000)
  })

  it('409 premium_not_set, then 404 price_unavailable', async () => {
    const notSet = await setup({ premium: null }).board()
    expect([notSet.status, notSet.body.error.code]).toEqual([409, 'premium_not_set'])
    const noPrice = await setup({ noPrice: true }).board()
    expect([noPrice.status, noPrice.body.error.code]).toEqual([404, 'price_unavailable'])
  })

  it('403 for a customer or a suspended shop', async () => {
    expect((await setup().board('customer')).status).toBe(403)
    expect((await setup({ status: 'suspended' }).board()).status).toBe(403)
  })
})

describe('B7: effective premium and shop gram price, 3 types x running / finished / no offer (checked by hand)', () => {
  const FINISHED = '2026-12-01T00:00:00Z'
  // [type, base, offer, state, expected premium value, expected 21K gram price]. Market 21K = 525000.
  it.each([
    ['per_piece', 10_000, 4_000, 'running', 4_000, 525_000],
    ['per_piece', 10_000, 4_000, 'finished', 10_000, 525_000],
    ['per_piece', 10_000, 4_000, 'none', 10_000, 525_000],
    ['per_gram', 5000, 3000, 'running', 3000, 528_000],
    ['per_gram', 5000, 3000, 'finished', 5000, 530_000],
    ['per_gram', 5000, 3000, 'none', 5000, 530_000],
    ['percent', 2, 1, 'running', 1, 530_250],
    ['percent', 2, 1, 'finished', 2, 535_500],
    ['percent', 2, 1, 'none', 2, 535_500],
  ] as const)('%s base %d offer %d, %s', (type, baseValue, offerValue, state, expectedValue, expected21) => {
    const window =
      state === 'none'
        ? null
        : offer({
            premium_type: type,
            premium_value: offerValue,
            ...(state === 'finished' ? { ends_at: FINISHED } : {}),
          })
    const result = effectivePremium({ type, value: baseValue }, window, NOW)
    expect(result).toEqual({ type, value: expectedValue })
    expect(shopGramPricePiasters(525_000, result as Premium)).toBe(expected21)
  })
})