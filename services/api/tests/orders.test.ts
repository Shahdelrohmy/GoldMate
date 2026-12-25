import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import type { MarketplaceRepo, PublicShopRow } from '../src/db/marketplace.js'
import type { NewOrder, OrderRow, OrdersRepo } from '../src/db/orders.js'
import type { ShopsRepo } from '../src/db/shops.js'
import { shownStatus } from '../src/domain/orders.js'
import type { TokenVerifier } from '../src/services/auth.js'
import { cancelOrder, createOrder, payOrder } from '../src/services/orders.js'

// F-22: orders, sandbox payment, Price Lock, shop steps, and the public shop page.

const users = {
  customer: { id: 'c1', role: 'individual' as const },
  other: { id: 'c2', role: 'individual' as const },
  shop1: { id: 'owner1', role: 'shop' as const },
  shop2: { id: 'owner2', role: 'shop' as const },
}
const verifyToken: TokenVerifier = async (token) => users[token as keyof typeof users] ?? null
const SHOP1 = '00000000-0000-4000-8000-000000000001'
const SHOP2 = '00000000-0000-4000-8000-000000000002'
const P1 = '10000000-0000-4000-8000-000000000001'
const P2 = '10000000-0000-4000-8000-000000000002'

const shopRow = (id: string, name: string): PublicShopRow => ({
  id, name, address: 'Street 1, Cairo', phone: '01000000000', latitude: null, longitude: null, premium_type: 'per_gram', premium_value: 5000,
})
const product = (id: string, tenant: string) => ({
  id, tenant_id: tenant, name: 'Coin 8g', piece_type: 'coin' as const, karat: 21 as const, weight_g: 8, image_path: null, image_url: null,
})

function setup() {
  const gram = { value: 600_000 }
  const rows = new Map<string, OrderRow>()
  const vault: { user: string; price: number }[] = []
  const invoices: { shop: string; price: number }[] = []
  const lockMinutes = 10

  const orders: OrdersRepo = {
    async insert(f: NewOrder) {
      const row: OrderRow = { ...f, id: randomUUID(), shop_name: f.tenant_id === SHOP1 ? 'Shop One' : 'Shop Two', status: 'awaiting_payment', paid_at: null, created_at: new Date().toISOString() }
      rows.set(row.id, row)
      return { ...row }
    },
    find: async (id) => (rows.has(id) ? { ...rows.get(id)! } : null),
    listByUser: async (u) => [...rows.values()].filter((r) => r.user_id === u),
    listByShop: async (t) => [...rows.values()].filter((r) => r.tenant_id === t),
    async pay(id) {
      const r = rows.get(id)
      if (!r) return 'not_found'
      if (r.status !== 'awaiting_payment') return 'not_payable'
      if (new Date(r.lock_expires_at) <= new Date()) return 'expired'
      r.status = 'paid'
      r.paid_at = new Date().toISOString()
      invoices.push({ shop: r.tenant_id, price: r.price_piasters })
      if (r.user_id) vault.push({ user: r.user_id, price: r.price_piasters })
      return 'ok'
    },
    async advance(t, id, from, to) {
      const r = rows.get(id)
      if (!r || r.tenant_id !== t || r.status !== from) return false
      r.status = to
      return true
    },
    async cancelOwn(u, id) {
      const r = rows.get(id)
      if (!r || r.user_id !== u || r.status !== 'awaiting_payment') return false
      r.status = 'cancelled'
      return true
    },
    setting: async (key) => (key === 'price_lock_minutes' ? lockMinutes : null),
  }
  const market: MarketplaceRepo = {
    approvedShops: async () => [shopRow(SHOP1, 'Shop One'), shopRow(SHOP2, 'Shop Two')],
    offers: async () => new Map(),
    salesCounts: async () => new Map(),
    ratings: async () => new Map(),
    findProduct: async (id) => (id === P1 ? product(P1, SHOP1) : id === P2 ? product(P2, SHOP2) : null),
    readSetting: async () => 5,
  }
  const shops = {
    findByOwner: async (owner: string) => ({ id: owner === 'owner1' ? SHOP1 : SHOP2, owner_id: owner, status: 'approved' }),
  } as unknown as ShopsRepo
  const productsRepo = { list: async (t: string) => (t === SHOP1 ? [product(P1, SHOP1)] : [product(P2, SHOP2)]), listMany: async () => [] } as never
  const readPrice = async () => ({ fetched_at: '2026-12-25T10:00:00Z', gram_price_piasters: { '24': gram.value, '21': gram.value * 0.875, '18': gram.value * 0.75 } })
  const app = createApp({ verifyToken, marketplaceRepo: market, productsRepo, ordersRepo: orders, shopsRepo: shops, readPrice } as never)
  const send = (method: 'get' | 'post', path: string, token?: string, body?: object) => {
    let req = request(app)[method](path)
    if (token) req = req.set('Authorization', `Bearer ${token}`)
    return body ? req.send(body) : req
  }
  return { send, rows, vault, invoices, gram, deps: { orders, market: { market, products: productsRepo, readPrice } } }
}

describe('create and pay', () => {
  it('401 without a token', async () => {
    expect((await setup().send('post', '/orders', undefined, { product_id: P1 })).status).toBe(401)
  })

  it('locks the price when the order is created', async () => {
    const { send, gram } = setup()
    const created = await send('post', '/orders', 'customer', { product_id: P1 })
    expect(created.status).toBe(201)
    const locked = created.body.price_piasters
    expect(locked).toBeGreaterThan(0)
    expect(created.body).toMatchObject({ status: 'awaiting_payment', shop: { id: SHOP1, name: 'Shop One' }, product_name: 'Coin 8g' })
    gram.value = 999_999 // the gold price moves while the customer pays
    const paid = await send('post', `/orders/${created.body.id}/pay`, 'customer', {})
    expect(paid.body).toMatchObject({ status: 'paid', price_piasters: locked })
    expect((await send('post', '/orders', 'customer', { product_id: P1 })).body.price_piasters).toBeGreaterThan(locked)
  })

  it('payment adds the sale to the invoices and the piece to the Vault of an app customer', async () => {
    const { send, vault, invoices } = setup()
    const o = (await send('post', '/orders', 'customer', { product_id: P1 })).body
    await send('post', `/orders/${o.id}/pay`, 'customer', {})
    expect(vault).toEqual([{ user: 'c1', price: o.price_piasters }])
    expect(invoices).toEqual([{ shop: SHOP1, price: o.price_piasters }])
    expect((await send('post', `/orders/${o.id}/pay`, 'customer', {})).status).toBe(409) // never twice
    expect(vault).toHaveLength(1)
  })

  it('a declined test card leaves the order waiting, and a retry works', async () => {
    const { send, vault } = setup()
    const o = (await send('post', '/orders', 'customer', { product_id: P1 })).body
    const declined = await send('post', `/orders/${o.id}/pay`, 'customer', { simulate: 'declined' })
    expect(declined.status).toBe(402)
    expect(declined.body.error.code).toBe('payment_declined')
    expect(vault).toHaveLength(0)
    expect((await send('post', `/orders/${o.id}/pay`, 'customer', {})).body.status).toBe('paid')
  })

  it('an expired Price Lock cannot be paid (410) and shows as expired', async () => {
    const { deps } = setup()
    const past = new Date(Date.now() - 30 * 60_000)
    const o = await createOrder(deps as never, 'c1', { product_id: P1 }, past)
    await expect(payOrder(deps as never, 'c1', o.id, { simulate: 'success' })).rejects.toMatchObject({ status: 410 })
    expect(shownStatus('awaiting_payment', o.lock_expires_at, new Date())).toBe('expired')
    expect(shownStatus('paid', o.lock_expires_at, new Date())).toBe('paid')
  })

  it('only the customer can pay or cancel; cancel works while waiting', async () => {
    const { send, deps } = setup()
    const o = (await send('post', '/orders', 'customer', { product_id: P1 })).body
    expect((await send('post', `/orders/${o.id}/pay`, 'other', {})).status).toBe(404)
    expect((await send('post', `/orders/${o.id}/cancel`, 'other')).status).toBe(404)
    expect((await send('post', `/orders/${o.id}/cancel`, 'customer')).body.status).toBe('cancelled')
    expect((await send('post', `/orders/${o.id}/pay`, 'customer', {})).status).toBe(409)
    await expect(cancelOrder(deps as never, 'c1', o.id)).rejects.toMatchObject({ status: 409 })
  })

  it('400 for a bad product id, 404 for an unknown product, list shows only my orders', async () => {
    const { send } = setup()
    expect((await send('post', '/orders', 'customer', { product_id: 'x' })).status).toBe(400)
    expect((await send('post', '/orders', 'customer', { product_id: '10000000-0000-4000-8000-0000000000ff' })).status).toBe(404)
    await send('post', '/orders', 'customer', { product_id: P1 })
    expect((await send('get', '/orders', 'customer')).body).toHaveLength(1)
    expect((await send('get', '/orders', 'other')).body).toHaveLength(0)
  })
})

describe('shop side', () => {
  it('sees its own orders and moves paid -> ready -> completed, in that order only', async () => {
    const { send } = setup()
    const o = (await send('post', '/orders', 'customer', { product_id: P1 })).body
    await send('post', `/orders/${o.id}/pay`, 'customer', {})
    const list = await send('get', '/shops/me/orders', 'shop1')
    expect(list.body).toHaveLength(1)
    expect(list.body[0].customer).toEqual({ type: 'app', name: null, phone: null })
    expect((await send('get', '/shops/me/orders', 'shop2')).body).toHaveLength(0)
    expect((await send('post', `/shops/me/orders/${o.id}/status`, 'shop1', { status: 'completed' })).status).toBe(409)
    expect((await send('post', `/shops/me/orders/${o.id}/status`, 'shop1', { status: 'ready' })).body.status).toBe('ready')
    expect((await send('post', `/shops/me/orders/${o.id}/status`, 'shop1', { status: 'completed' })).body.status).toBe('completed')
    expect((await send('post', `/shops/me/orders/${o.id}/status`, 'shop1', { status: 'ready' })).status).toBe(409)
  })

  it("another shop cannot touch the order, a customer cannot use shop routes, bad status is 400", async () => {
    const { send } = setup()
    const o = (await send('post', '/orders', 'customer', { product_id: P1 })).body
    await send('post', `/orders/${o.id}/pay`, 'customer', {})
    expect((await send('post', `/shops/me/orders/${o.id}/status`, 'shop2', { status: 'ready' })).status).toBe(404)
    expect((await send('get', '/shops/me/orders', 'customer')).status).toBe(403)
    expect((await send('post', `/shops/me/orders/${o.id}/status`, 'shop1', { status: 'paid' })).status).toBe(400)
  })
})

describe('public shop page and guest order', () => {
  it('serves the page with a strict policy, and the public JSON without private fields', async () => {
    const { send } = setup()
    const page = await send('get', `/s/${SHOP1}`)
    expect(page.status).toBe(200)
    expect(page.headers['content-security-policy']).toContain("default-src 'none'")
    expect(page.text).not.toMatch(/innerHTML/)
    const json = await send('get', `/public/shops/${SHOP1}`)
    expect(json.status).toBe(200)
    expect(json.body.shop).toMatchObject({ id: SHOP1, name: 'Shop One' })
    expect(JSON.stringify(json.body)).not.toMatch(/license|owner_id|latitude/)
    expect(json.body.products).toHaveLength(1)
    expect((await send('get', '/public/shops/not-an-id')).status).toBe(404)
  })

  it('a visitor orders and pays in one step: sale counted, no Vault record', async () => {
    const { send, vault, invoices } = setup()
    const res = await send('post', `/public/shops/${SHOP1}/orders`, undefined, { product_id: P1, name: 'Mona', phone: '01012345678' })
    expect(res.status).toBe(201)
    expect(res.body.status).toBe('paid')
    expect(res.body).not.toHaveProperty('customer')
    expect(invoices).toHaveLength(1)
    expect(vault).toHaveLength(0)
    const shopView = (await send('get', '/shops/me/orders', 'shop1')).body[0]
    expect(shopView.customer).toEqual({ type: 'guest', name: 'Mona', phone: '01012345678' })
  })

  it('validates the visitor, refuses another shop\'s product, and a declined card creates nothing', async () => {
    const { send, rows } = setup()
    const url = `/public/shops/${SHOP1}/orders`
    expect((await send('post', url, undefined, { product_id: P1, name: '', phone: '01012345678' })).status).toBe(400)
    expect((await send('post', url, undefined, { product_id: P1, name: 'A', phone: 'abc' })).status).toBe(400)
    expect((await send('post', url, undefined, { product_id: P2, name: 'A', phone: '01012345678' })).status).toBe(404)
    expect((await send('post', url, undefined, { product_id: P1, name: 'A', phone: '01012345678', simulate: 'declined' })).status).toBe(402)
    expect(rows.size).toBe(0)
  })

  it('limits visitor orders: 429 after 10 in a window', async () => {
    const { send } = setup()
    const url = `/public/shops/${SHOP1}/orders`
    let last = 0
    for (let i = 0; i < 11; i++) last = (await send('post', url, undefined, { product_id: P1, name: 'A', phone: '01012345678' })).status
    expect(last).toBe(429)
  })
})
