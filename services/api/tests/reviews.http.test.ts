import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import type { ReviewRow, ReviewsRepo } from '../src/db/reviews.js'
import type { TokenVerifier } from '../src/services/auth.js'
import { fakeShopsRepo, shopRow } from './helpers/fakeShopsRepo.js'

// F-23: reviews routes (shop side + marketplace side), with in-memory fakes.

const OWNER = '00000000-0000-4000-8000-00000000000a'
const OTHER_OWNER = '00000000-0000-4000-8000-00000000000c'
const PENDING_OWNER = '00000000-0000-4000-8000-00000000000d'
const CUSTOMER = '00000000-0000-4000-8000-00000000000b'
const CUSTOMER2 = '00000000-0000-4000-8000-00000000000e'

const verifyToken: TokenVerifier = async (token) => {
  if (token === 'shop') return { id: OWNER, role: 'shop' }
  if (token === 'other') return { id: OTHER_OWNER, role: 'shop' }
  if (token === 'pending') return { id: PENDING_OWNER, role: 'shop' }
  if (token === 'customer') return { id: CUSTOMER, role: 'individual' }
  if (token === 'customer2') return { id: CUSTOMER2, role: 'individual' }
  return null
}

function setup(options: { settings?: Record<string, unknown>; redeemed?: string[] } = {}) {
  const shop = shopRow(OWNER, { status: 'approved' })
  const otherShop = shopRow(OTHER_OWNER, { status: 'approved' })
  const pendingShop = shopRow(PENDING_OWNER, { status: 'pending' })
  const approved = [shop, otherShop]
  const owners = new Map(approved.map((s) => [s.id, OWNER === s.owner_id ? OWNER : OTHER_OWNER]))

  const rows: Array<{ tenantId: string; row: ReviewRow }> = []
  const redeemed = new Set(options.redeemed ?? [])
  let clock = 0
  const nextTime = () => new Date(Date.UTC(2026, 11, 1, 0, 0, clock++)).toISOString()

  const repo: ReviewsRepo = {
    async findApprovedShop(shopId) {
      const owner = owners.get(shopId)
      return owner ? { id: shopId, owner_id: owner } : null
    },
    async list(tenantId) {
      return rows
        .filter((r) => r.tenantId === tenantId)
        .map((r) => r.row)
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
    },
    async findByUser(tenantId, userId) {
      return rows.find((r) => r.tenantId === tenantId && r.row.user_id === userId)?.row ?? null
    },
    async hasRedeemedInvoice(tenantId, userId) {
      return redeemed.has(`${tenantId}:${userId}`)
    },
    async upsert(tenantId, userId, fields) {
      const existing = rows.find((r) => r.tenantId === tenantId && r.row.user_id === userId)
      if (existing) {
        existing.row = { ...existing.row, rating: fields.rating, comment: fields.comment }
        return existing.row
      }
      const row: ReviewRow = {
        id: randomUUID(),
        user_id: userId,
        rating: fields.rating,
        comment: fields.comment,
        reply: null,
        replied_at: null,
        created_at: nextTime(),
      }
      rows.push({ tenantId, row })
      return row
    },
    async setReply(tenantId, reviewId, reply) {
      const found = rows.find((r) => r.tenantId === tenantId && r.row.id === reviewId)
      if (!found) return null
      found.row = { ...found.row, reply, replied_at: nextTime() }
      return found.row
    },
    async readSetting(key) {
      return options.settings?.[key] ?? null
    },
  }

  const app = createApp({
    verifyToken,
    shopsRepo: fakeShopsRepo([shop, otherShop, pendingShop]).repo,
    reviewsRepo: repo,
  })

  const send = (method: 'get' | 'put', path: string, token = 'customer', body?: object) =>
    request(app)[method](path).set('Authorization', `Bearer ${token}`).send(body)

  const addReview = (tenantId: string, userId: string, rating: number, comment: string | null = null) =>
    repo.upsert(tenantId, userId, { rating, comment })

  return { shop, otherShop, pendingShop, repo, rows, redeemed, send, addReview }
}

describe('shop side: GET /shops/me/reviews', () => {
  it('approved shop owner sees own reviews, without user_id', async () => {
    const s = setup()
    await s.addReview(s.shop.id, CUSTOMER, 5, 'great')
    await s.addReview(s.otherShop.id, CUSTOMER, 1, 'not mine')
    const res = await s.send('get', '/shops/me/reviews', 'shop')
    expect(res.status).toBe(200)
    expect(res.body.reviews).toHaveLength(1)
    expect(res.body.reviews[0].comment).toBe('great')
    expect(res.body.reviews[0]).not.toHaveProperty('user_id')
  })
  it('no token: 401', async () => {
    expect((await setup().send('get', '/shops/me/reviews', 'nobody')).status).toBe(401)
  })
  it('individual role: 403', async () => {
    expect((await setup().send('get', '/shops/me/reviews', 'customer')).status).toBe(403)
  })
  it('shop not approved: 403', async () => {
    expect((await setup().send('get', '/shops/me/reviews', 'pending')).status).toBe(403)
  })
})

describe('shop side: PUT /shops/me/reviews/:id/reply', () => {
  it('replies to a review of own shop', async () => {
    const s = setup()
    const review = await s.addReview(s.shop.id, CUSTOMER, 4)
    const res = await s.send('put', `/shops/me/reviews/${review.id}/reply`, 'shop', { reply: 'Thank you' })
    expect(res.status).toBe(200)
    expect(res.body.reply).toBe('Thank you')
    expect(res.body.replied_at).not.toBeNull()
  })
  it('review of another shop: 404 and nothing changes', async () => {
    const s = setup()
    const review = await s.addReview(s.otherShop.id, CUSTOMER, 4)
    const res = await s.send('put', `/shops/me/reviews/${review.id}/reply`, 'shop', { reply: 'Hi' })
    expect(res.status).toBe(404)
    expect(review.reply).toBeNull()
  })
  it('review id that is not a uuid: 404', async () => {
    const res = await setup().send('put', '/shops/me/reviews/abc/reply', 'shop', { reply: 'Hi' })
    expect(res.status).toBe(404)
  })
  it.each([[{}], [{ reply: '' }], [{ reply: '   ' }], [{ reply: 'x'.repeat(1001) }]])('invalid reply %j: 400', async (body) => {
    const s = setup()
    const review = await s.addReview(s.shop.id, CUSTOMER, 4)
    const res = await s.send('put', `/shops/me/reviews/${review.id}/reply`, 'shop', body)
    expect(res.status).toBe(400)
  })
  it('individual role: 403', async () => {
    const s = setup()
    const review = await s.addReview(s.shop.id, CUSTOMER, 4)
    expect((await s.send('put', `/shops/me/reviews/${review.id}/reply`, 'customer', { reply: 'Hi' })).status).toBe(403)
  })
})

describe('marketplace: GET /marketplace/shops/:id/reviews', () => {
  it('returns bayesian rating, count, newest first, mine only for the caller', async () => {
    const s = setup({ settings: { rating_prior_mean: 3.5, rating_prior_weight: 5, low_star_weight: 2 } })
    await s.addReview(s.shop.id, CUSTOMER, 5, 'first')
    await s.addReview(s.shop.id, CUSTOMER2, 1, 'second')
    const res = await s.send('get', `/marketplace/shops/${s.shop.id}/reviews`, 'customer')
    expect(res.status).toBe(200)
    // (5*3.5 + 1*5 + 2*1) / (5 + 1 + 2) = 3.0625
    expect(res.body.rating).toBeCloseTo(3.06, 2)
    expect(res.body.reviews_count).toBe(2)
    expect(res.body.reviews.map((r: { comment: string }) => r.comment)).toEqual(['second', 'first'])
    expect(res.body.reviews.map((r: { mine: boolean }) => r.mine)).toEqual([false, true])
    for (const r of res.body.reviews) expect(r).not.toHaveProperty('user_id')
  })
  it('uses defaults when settings are missing', async () => {
    const s = setup()
    await s.addReview(s.shop.id, CUSTOMER, 5)
    const res = await s.send('get', `/marketplace/shops/${s.shop.id}/reviews`)
    // (5*3.5 + 5) / (5 + 1) = 3.75
    expect(res.body.rating).toBeCloseTo(3.75, 2)
  })
  it('shop with no reviews: rating null, count 0', async () => {
    const s = setup()
    const res = await s.send('get', `/marketplace/shops/${s.shop.id}/reviews`)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({ rating: null, reviews_count: 0, reviews: [] })
  })
  it('unknown shop: 404. Not approved shop: 404. No token: 401', async () => {
    const s = setup()
    expect((await s.send('get', `/marketplace/shops/${randomUUID()}/reviews`)).status).toBe(404)
    expect((await s.send('get', `/marketplace/shops/${s.shop.id}/reviews`, 'nobody')).status).toBe(401)
  })
})

describe('marketplace: /marketplace/shops/:id/reviews/me', () => {
  it('GET: 404 when the user has no review, 200 when has', async () => {
    const s = setup()
    const url = `/marketplace/shops/${s.shop.id}/reviews/me`
    expect((await s.send('get', url)).status).toBe(404)
    await s.addReview(s.shop.id, CUSTOMER, 4, 'ok')
    const res = await s.send('get', url)
    expect(res.status).toBe(200)
    expect(res.body.mine).toBe(true)
    expect(res.body).not.toHaveProperty('user_id')
  })
  it('PUT without a redeemed invoice: 403 and nothing saved', async () => {
    const s = setup()
    const res = await s.send('put', `/marketplace/shops/${s.shop.id}/reviews/me`, 'customer', { rating: 5 })
    expect(res.status).toBe(403)
    expect(s.rows).toHaveLength(0)
  })
  it('PUT with an invoice redeemed at ANOTHER shop: 403', async () => {
    const s = setup({ redeemed: [] })
    s.redeemed.add(`${s.otherShop.id}:${CUSTOMER}`)
    const res = await s.send('put', `/marketplace/shops/${s.shop.id}/reviews/me`, 'customer', { rating: 5 })
    expect(res.status).toBe(403)
  })
  it('PUT by the shop owner on own shop: 403 even with an invoice', async () => {
    const s = setup()
    s.redeemed.add(`${s.shop.id}:${OWNER}`)
    const res = await s.send('put', `/marketplace/shops/${s.shop.id}/reviews/me`, 'shop', { rating: 5 })
    expect(res.status).toBe(403)
  })
  it('PUT on unknown shop: 404', async () => {
    const res = await setup().send('put', `/marketplace/shops/${randomUUID()}/reviews/me`, 'customer', { rating: 5 })
    expect(res.status).toBe(404)
  })
  it('PUT creates (200) then updates (200); missing comment is null', async () => {
    const s = setup()
    s.redeemed.add(`${s.shop.id}:${CUSTOMER}`)
    const url = `/marketplace/shops/${s.shop.id}/reviews/me`
    const created = await s.send('put', url, 'customer', { rating: 4 })
    expect(created.status).toBe(200)
    expect(created.body.comment).toBeNull()
    const updated = await s.send('put', url, 'customer', { rating: 2, comment: 'changed my mind' })
    expect(updated.status).toBe(200)
    expect(updated.body.rating).toBe(2)
    expect(s.rows).toHaveLength(1)
  })
  it('user id comes from the token, not from the body', async () => {
    const s = setup()
    s.redeemed.add(`${s.shop.id}:${CUSTOMER}`)
    await s.send('put', `/marketplace/shops/${s.shop.id}/reviews/me`, 'customer', { rating: 4, user_id: CUSTOMER2 })
    expect(s.rows[0]?.row.user_id).toBe(CUSTOMER)
  })
  it('updating a review keeps the shop reply', async () => {
    const s = setup()
    s.redeemed.add(`${s.shop.id}:${CUSTOMER}`)
    const url = `/marketplace/shops/${s.shop.id}/reviews/me`
    const created = await s.send('put', url, 'customer', { rating: 3 })
    await s.send('put', `/shops/me/reviews/${created.body.id}/reply`, 'shop', { reply: 'Sorry about that' })
    const updated = await s.send('put', url, 'customer', { rating: 5 })
    expect(updated.body.reply).toBe('Sorry about that')
    expect(updated.body.replied_at).not.toBeNull()
  })
  it.each([[{ rating: 0 }], [{ rating: 6 }], [{ rating: 3.5 }], [{}], [{ rating: 4, comment: 'x'.repeat(1001) }]])('invalid body %j: 400', async (body) => {
    const s = setup()
    s.redeemed.add(`${s.shop.id}:${CUSTOMER}`)
    const res = await s.send('put', `/marketplace/shops/${s.shop.id}/reviews/me`, 'customer', body)
    expect(res.status).toBe(400)
  })
})
describe('marketplace reviews: a shop that is not approved', () => {
  it('404 on read, my review and write, even with a redeemed invoice', async () => {
    const s = setup()
    s.redeemed.add(`${s.pendingShop.id}:${CUSTOMER}`)
    const base = `/marketplace/shops/${s.pendingShop.id}/reviews`

    expect((await s.send('get', base)).status).toBe(404)
    expect((await s.send('get', `${base}/me`)).status).toBe(404)
    expect((await s.send('put', `${base}/me`, 'customer', { rating: 5 })).status).toBe(404)
    expect(s.rows).toHaveLength(0)
  })
})
