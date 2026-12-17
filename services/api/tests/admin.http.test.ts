import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import type { AdminRepo, PriceRangeRow, SettingRow, ShopRow, ShopStatus } from '../src/db/admin.js'
import type { AuthUser, TokenVerifier } from '../src/services/auth.js'

const users: Record<string, AuthUser> = {
  individual: { id: 'u1', role: 'individual' },
  shop: { id: 'u2', role: 'shop' },
  admin: { id: 'u3', role: 'admin' },
}
const verifyToken: TokenVerifier = async (token) => users[token] ?? null

const SHOP = '00000000-0000-4000-8000-000000000001'
const RANGE = '00000000-0000-4000-8000-000000000002'
const MISSING = '00000000-0000-4000-8000-000000000009'
const NOW = '2026-12-11T00:00:00.000Z'

// Test values only, not real market numbers.
const rangeInput = { piece_type: 'coin', min_weight_g: 7, max_weight_g: 9, min_pct: 1, max_pct: 5 }

function fakeAdminRepo(status: ShopStatus = 'pending', licensePath = 'owner-1/license.jpg') {
  const shop: ShopRow = {
    id: SHOP, owner_id: 'owner-1', name: 'Shop', address: 'Cairo', latitude: null, longitude: null, phone: '0100',
    license_path: licensePath, status, rejection_reason: null, premium_type: null, premium_value: null, created_at: NOW,
  }
  const settings = new Map<string, SettingRow>()
  const ranges = new Map<string, PriceRangeRow>([[RANGE, { id: RANGE, ...rangeInput, piece_type: 'coin', source_note: null, updated_at: NOW }]])
  const calls: string[] = []

  const repo: AdminRepo = {
    async listShops(wanted) {
      calls.push(`list:${wanted ?? 'all'}`)
      return !wanted || wanted === shop.status ? [shop] : []
    },
    findShop: async (id) => (id === SHOP ? { ...shop } : null),
    async approveShop() {
      if (shop.status !== 'pending') return false
      shop.status = 'approved'
      return true
    },
    async rejectShop(_id, reason) {
      if (shop.status !== 'pending') return false
      shop.status = 'rejected'
      shop.rejection_reason = reason
      return true
    },
    async licenseUrl(path, seconds) {
      return `https://signed.test/${path}?ttl=${seconds}`
    },
    getSetting: async (key) => settings.get(key) ?? null,
    async saveSetting(key, value, adminId) {
      calls.push(`save:${key}:${value}:${adminId}`)
      const row = { value, updated_at: NOW }
      settings.set(key, row)
      return row
    },
    listRanges: async () => [...ranges.values()],
    findRange: async (id) => ranges.get(id) ?? null,
    async insertRange(fields) {
      calls.push('insertRange')
      return { id: MISSING, updated_at: NOW, ...fields }
    },
    async updateRange(id, fields) {
      const row = { id, updated_at: NOW, ...fields }
      ranges.set(id, row)
      return row
    },
    deleteRange: async (id) => ranges.delete(id),
  }

  return { repo, calls, shop }
}

type Method = 'get' | 'post' | 'put' | 'patch' | 'delete'

function send(repo: AdminRepo, method: Method, url: string, token: string | null = 'admin', body?: object) {
  const req = request(createApp({ verifyToken, adminRepo: repo }))[method](url)
  if (token) req.set('Authorization', `Bearer ${token}`)
  return body ? req.send(body) : req
}

const endpoints: [Method, string, object | undefined, number][] = [
  ['get', '/admin/shops?status=pending', undefined, 200],
  ['get', `/admin/shops/${SHOP}`, undefined, 200],
  ['post', `/admin/shops/${SHOP}/approve`, undefined, 200],
  ['post', `/admin/shops/${SHOP}/reject`, { reason: 'Unclear photo' }, 200],
  ['get', '/admin/settings/zakat_rate', undefined, 200],
  ['put', '/admin/settings/zakat_rate', { value: 0.025 }, 200],
  ['get', '/admin/price-ranges', undefined, 200],
  ['post', '/admin/price-ranges', rangeInput, 201],
  ['patch', `/admin/price-ranges/${RANGE}`, { max_pct: 6 }, 200],
  ['delete', `/admin/price-ranges/${RANGE}`, undefined, 204],
]

describe.each(endpoints)('%s %s', (method, url, body, ok) => {
  it('401 without a token', async () => {
    expect((await send(fakeAdminRepo().repo, method, url, null, body)).status).toBe(401)
  })

  it.each(['individual', 'shop'])('403 for role %s, nothing changes', async (role) => {
    const { repo, calls, shop } = fakeAdminRepo()

    expect((await send(repo, method, url, role, body)).status).toBe(403)
    expect(calls).toEqual([])
    expect(shop.status).toBe('pending')
  })

  it(`${ok} for the admin`, async () => {
    expect((await send(fakeAdminRepo().repo, method, url, 'admin', body)).status).toBe(ok)
  })
})

describe('admin shops', () => {
  it('filters by status and rejects an unknown one', async () => {
    const { repo, calls } = fakeAdminRepo()

    expect((await send(repo, 'get', '/admin/shops?status=approved')).body).toEqual([])
    expect((await send(repo, 'get', '/admin/shops?status=nope')).status).toBe(400)
    expect(calls).toEqual(['list:approved'])
  })

  it('gives a temporary license link', async () => {
    const res = await send(fakeAdminRepo().repo, 'get', `/admin/shops/${SHOP}`)

    expect(res.body.license_url).toBe('https://signed.test/owner-1/license.jpg?ttl=300')
    expect(res.body.premium).toBeNull()
  })

  it.each(['other-user/license.jpg', 'owner-1/../other-user/license.jpg'])('never signs %s', async (path) => {
    const res = await send(fakeAdminRepo('pending', path).repo, 'get', `/admin/shops/${SHOP}`)

    expect(res.body.license_url).toBeNull()
  })

  it('rejects with the reason, and needs one', async () => {
    const { repo } = fakeAdminRepo()

    expect((await send(repo, 'post', `/admin/shops/${SHOP}/reject`, 'admin', { reason: '  ' })).status).toBe(400)
    const res = await send(repo, 'post', `/admin/shops/${SHOP}/reject`, 'admin', { reason: 'Unclear photo' })
    expect(res.body).toMatchObject({ status: 'rejected', rejection_reason: 'Unclear photo' })
  })

  it.each(['approved', 'rejected', 'suspended'] as const)('409 when the shop is %s', async (status) => {
    const res = await send(fakeAdminRepo(status).repo, 'post', `/admin/shops/${SHOP}/approve`)

    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('conflict')
  })

  it.each([MISSING, 'not-an-id'])('404 for %s', async (id) => {
    expect((await send(fakeAdminRepo().repo, 'post', `/admin/shops/${id}/approve`)).status).toBe(404)
  })
})

describe('admin settings', () => {
  it('saves who changed it and returns the new value', async () => {
    const { repo, calls } = fakeAdminRepo()
    const res = await send(repo, 'put', '/admin/settings/local_market_premium_pct', 'admin', { value: 2 })

    expect(res.body).toEqual({ key: 'local_market_premium_pct', value: 2, updated_at: NOW })
    expect(calls).toEqual(['save:local_market_premium_pct:2:u3'])
  })

  it('a setting that is not set yet is null', async () => {
    const res = await send(fakeAdminRepo().repo, 'get', '/admin/settings/default_spread_piasters_per_gram')

    expect(res.body).toEqual({ key: 'default_spread_piasters_per_gram', value: null, updated_at: null })
  })

  it.each([
    ['default_spread_piasters_per_gram', -1],
    ['default_spread_piasters_per_gram', 1.5],
    ['local_market_premium_pct', 51],
    ['zakat_nisab_g', 0],
    ['zakat_rate', 2.5],
    ['zakat_rate', '0.025'],
  ])('400 and nothing saved: %s = %s', async (key, value) => {
    const { repo, calls } = fakeAdminRepo()

    expect((await send(repo, 'put', `/admin/settings/${key}`, 'admin', { value })).status).toBe(400)
    expect(calls).toEqual([])
  })

  it.each(['consent_policy_version', 'toString', 'nope'])('404 for the key %s', async (key) => {
    expect((await send(fakeAdminRepo().repo, 'put', `/admin/settings/${key}`, 'admin', { value: 1 })).status).toBe(404)
  })
})

describe('admin price ranges', () => {
  it.each([
    ['weights reversed', { ...rangeInput, max_weight_g: 6 }],
    ['percentages reversed', { ...rangeInput, max_pct: 0 }],
    ['jewelry', { ...rangeInput, piece_type: 'jewelry' }],
    ['too many decimals', { ...rangeInput, min_pct: 1.234 }],
  ])('400: %s', async (_name, body) => {
    expect((await send(fakeAdminRepo().repo, 'post', '/admin/price-ranges', 'admin', body)).status).toBe(400)
  })

  it('PATCH checks the range as it will be after the change', async () => {
    const res = await send(fakeAdminRepo().repo, 'patch', `/admin/price-ranges/${RANGE}`, 'admin', { min_pct: 9 })

    expect(res.status).toBe(400)
  })

  it.each(['patch', 'delete'] as const)('%s: 404 for a missing range', async (method) => {
    expect((await send(fakeAdminRepo().repo, method, `/admin/price-ranges/${MISSING}`, 'admin', { max_pct: 6 })).status).toBe(404)
  })
})

describe('CORS for the Admin web', () => {
  const app = createApp({ verifyToken, adminWebOrigins: ['http://localhost:5173'] })

  it('answers the browser preflight of the Admin web', async () => {
    const res = await request(app).options('/me').set('Origin', 'http://localhost:5173')

    expect(res.status).toBe(204)
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173')
    expect(res.headers['access-control-allow-headers']).toContain('Authorization')
  })

  it('does not allow another origin', async () => {
    const res = await request(app).get('/health').set('Origin', 'http://evil.test')

    expect(res.headers['access-control-allow-origin']).toBeUndefined()
  })
})

describe('admin settings added in W4', () => {
  it.each([
    ['qr_token_ttl_minutes', 10, 61],
    ['deal_threshold_pct', 10, 101],
    ['label_tolerance_pct', 5, -1],
    ['rating_prior_mean', 3.5, 0],
    ['rating_prior_weight', 5, 1001],
    ['rating_prior_weight', 1, 0],
    ['low_star_weight', 2, 0.5],
  ])('%s saves %s and refuses %s', async (key, good, bad) => {
    const { repo } = fakeAdminRepo()
    expect((await send(repo, 'put', `/admin/settings/${key}`, 'admin', { value: good })).status).toBe(200)
    expect((await send(repo, 'put', `/admin/settings/${key}`, 'admin', { value: bad })).status).toBe(400)
  })
})
