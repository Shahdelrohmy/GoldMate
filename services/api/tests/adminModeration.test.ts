import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import type { AdminRepo, ShopRow, ShopStatus } from '../src/db/admin.js'
import type { AdminInvoiceRow, AdminModerationRepo } from '../src/db/adminModeration.js'
import type { AuthUser, TokenVerifier } from '../src/services/auth.js'

const users: Record<string, AuthUser> = {
  individual: { id: 'u1', role: 'individual' },
  shop: { id: 'u2', role: 'shop' },
  admin: { id: 'u3', role: 'admin' },
}
const verifyToken: TokenVerifier = async (token) => users[token] ?? null
const SHOP = '00000000-0000-4000-8000-000000000001'
const REVIEW = '00000000-0000-4000-8000-000000000002'
const MISSING = '00000000-0000-4000-8000-000000000009'
const NOW = new Date('2026-12-20T10:00:00.000Z')

function setup(status: ShopStatus = 'approved') {
  const shop: ShopRow = {
    id: SHOP, owner_id: 'owner-1', name: 'Shop', address: 'Cairo', latitude: null, longitude: null, phone: '0100',
    license_path: 'owner-1/l.jpg', status, rejection_reason: null, premium_type: null, premium_value: null, created_at: NOW.toISOString(),
  }
  const reviews = new Set([REVIEW])
  const invoice = (id: string, over: Partial<AdminInvoiceRow>): AdminInvoiceRow => ({
    id, shop: { id: SHOP, name: 'Shop' }, piece_type: 'coin', karat: 21, weight_g: 8, price_piasters: 100,
    created_at: '2026-12-20T09:00:00.000Z', expires_at: '2026-12-20T09:10:00.000Z', used_at: null, ...over,
  })
  const adminRepo = { findShop: async (id: string) => (id === SHOP ? { ...shop } : null), licenseUrl: async () => null } as unknown as AdminRepo
  const moderation: AdminModerationRepo = {
    async suspendShop(_id, reason) {
      if (shop.status !== 'approved') return false
      shop.status = 'suspended'
      shop.rejection_reason = reason
      return true
    },
    async reinstateShop() {
      if (shop.status !== 'suspended') return false
      shop.status = 'approved'
      shop.rejection_reason = null
      return true
    },
    listUsers: async (limit) => [{ id: 'u1', email: 'a@x.test', role: 'individual' as const, language: 'ar' as const, created_at: NOW.toISOString() }].slice(0, limit),
    listInvoices: async () => [
      invoice('a', { used_at: '2026-12-20T09:05:00.000Z' }),
      invoice('b', { expires_at: '2100-01-01T00:00:00.000Z' }),
      invoice('c', {}),
    ],
    listReviews: async () => [{ id: REVIEW, shop: { id: SHOP, name: 'Shop' }, rating: 1, comment: 'bad', reply: null, created_at: NOW.toISOString() }],
    async deleteReview(id) {
      return reviews.delete(id)
    },
  }
  const app = createApp({ verifyToken, adminRepo, adminModerationRepo: moderation } as never)
  const send = (method: 'get' | 'post' | 'delete', path: string, token = 'admin', body?: object) => {
    const req = request(app)[method](path).set('Authorization', `Bearer ${token}`)
    return body ? req.send(body) : req
  }
  return { send, shop }
}

describe('admin moderation: access', () => {
  it('401 without a token and 403 for non-admins on every route', async () => {
    const { send } = setup()
    const routes: ['get' | 'post' | 'delete', string][] = [
      ['post', `/admin/shops/${SHOP}/suspend`], ['post', `/admin/shops/${SHOP}/reinstate`], ['get', '/admin/users'],
      ['get', '/admin/invoices'], ['get', '/admin/reviews'], ['delete', `/admin/reviews/${REVIEW}`],
    ]
    for (const [method, path] of routes) {
      expect((await send(method, path, 'none')).status).toBe(401)
      expect((await send(method, path, 'individual')).status).toBe(403)
      expect((await send(method, path, 'shop')).status).toBe(403)
    }
  })
})

describe('suspend and reinstate', () => {
  it('suspends an approved shop with a reason, then reinstates it', async () => {
    const { send, shop } = setup()
    const res = await send('post', `/admin/shops/${SHOP}/suspend`, 'admin', { reason: 'Fake prices' })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ status: 'suspended', rejection_reason: 'Fake prices' })
    expect(shop.status).toBe('suspended')
    const back = await send('post', `/admin/shops/${SHOP}/reinstate`)
    expect(back.body).toMatchObject({ status: 'approved', rejection_reason: null })
  })
  it('400 without a reason, 409 for the wrong status, 404 for an unknown shop', async () => {
    expect((await setup().send('post', `/admin/shops/${SHOP}/suspend`, 'admin', {})).status).toBe(400)
    expect((await setup('pending').send('post', `/admin/shops/${SHOP}/suspend`, 'admin', { reason: 'x' })).status).toBe(409)
    expect((await setup('approved').send('post', `/admin/shops/${SHOP}/reinstate`)).status).toBe(409)
    expect((await setup().send('post', `/admin/shops/${MISSING}/suspend`, 'admin', { reason: 'x' })).status).toBe(404)
    expect((await setup().send('post', '/admin/shops/not-an-id/reinstate')).status).toBe(404)
  })
})

describe('lists', () => {
  it('users', async () => {
    const res = await setup().send('get', '/admin/users?limit=5')
    expect(res.body).toEqual([{ id: 'u1', email: 'a@x.test', role: 'individual', language: 'ar', created_at: NOW.toISOString() }])
  })
  it('invoices get a status: redeemed, pending, expired', async () => {
    const res = await setup().send('get', '/admin/invoices')
    expect(res.body.map((i: { status: string }) => i.status)).toEqual(['redeemed', 'pending', 'expired'])
    expect(JSON.stringify(res.body)).not.toMatch(/token|expires_at/)
  })
  it('400 for a bad limit', async () => {
    for (const q of ['limit=0', 'limit=501', 'limit=abc']) expect((await setup().send('get', `/admin/users?${q}`)).status).toBe(400)
  })
})

describe('reviews', () => {
  it('lists and deletes a review; deleting twice is 404', async () => {
    const { send } = setup()
    expect((await send('get', '/admin/reviews')).body[0]).toMatchObject({ id: REVIEW, rating: 1, shop: { name: 'Shop' } })
    expect((await send('delete', `/admin/reviews/${REVIEW}`)).status).toBe(204)
    expect((await send('delete', `/admin/reviews/${REVIEW}`)).status).toBe(404)
  })
})
