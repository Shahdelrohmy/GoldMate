import { randomUUID } from 'node:crypto'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import type { ProductFields, ProductRow, ProductsRepo } from '../src/db/products.js'
import { effectivePremium, productPricePiasters } from '../src/domain/premium.js'
import { AppError } from '../src/middleware/error.js'
import type { TokenVerifier } from '../src/services/auth.js'
import { fakeShopsRepo, shopRow } from './helpers/fakeShopsRepo.js'

// F-21: shop catalog.

const OWNER = '00000000-0000-4000-8000-00000000000a'
const OTHER_OWNER = '00000000-0000-4000-8000-00000000000c'

const verifyToken: TokenVerifier = async (token) => {
  if (token === 'shop') return { id: OWNER, role: 'shop' }
  if (token === 'other') return { id: OTHER_OWNER, role: 'shop' }
  if (token === 'customer') return { id: OWNER, role: 'individual' }
  return null
}

const coin = { name: 'Coin', piece_type: 'coin', karat: 21, weight_g: 8 } as const

function fakeProductsRepo() {
  type Stored = ProductFields & { id: string; tenant: string }
  const rows = new Map<string, Stored>()
  const strip = ({ tenant: _tenant, ...row }: Stored): ProductRow => ({
    ...row,
    image_url: row.image_path ? `https://img.test/${row.image_path}` : null,
  })
  const mine = (tenant: string, id: string) => (rows.get(id)?.tenant === tenant ? rows.get(id) : undefined)
  const repo: ProductsRepo = {
    async list(tenant) {
      return [...rows.values()].filter((r) => r.tenant === tenant).map(strip)
    },
    async listMany(tenants) {
      return [...rows.values()]
        .filter((r) => tenants.includes(r.tenant))
        .map((r) => ({ ...strip(r), tenant_id: r.tenant, created_at: '2026-12-01T00:00:00Z' }))
    },
    async insert(tenant, fields) {
      const row: Stored = { ...fields, id: randomUUID(), tenant }
      rows.set(row.id, row)
      return strip(row)
    },
    async update(tenant, id, changes) {
      const row = mine(tenant, id)
      if (!row) return null
      Object.assign(row, changes)
      return strip(row)
    },
    async remove(tenant, id) {
      return mine(tenant, id) !== undefined && rows.delete(id)
    },
  }
  return { repo, rows }
}

type Options = { status?: 'approved' | 'pending'; premium?: boolean; noPrice?: boolean; offer?: boolean }

function setup(options: Options = {}) {
  const premium = options.premium === false ? null : 2
  const shop = shopRow(OWNER, {
    status: options.status ?? 'approved',
    premium_type: premium === null ? null : 'percent',
    premium_value: premium,
  })
  const products = fakeProductsRepo()
  const app = createApp({
    verifyToken,
    shopsRepo: fakeShopsRepo([shop, shopRow(OTHER_OWNER, { status: 'approved' })]).repo,
    productsRepo: products.repo,
    offersRepo: {
      list: async (tenant) =>
        options.offer && tenant === shop.id
          ? [{
              image_path: null,
              image_url: null,
              id: 'offer',
              title: 'Sale',
              premium_type: 'percent',
              premium_value: 1,
              starts_at: '2000-01-01T00:00:00Z',
              ends_at: '2100-01-01T00:00:00Z',
            }]
          : [],
      insert: async () => { throw new Error('unused') },
      remove: async () => false,
    },
    readPrice: async () => {
      if (options.noPrice) throw new AppError(404, 'price_unavailable', 'No price data available')
      return { fetched_at: '2026-12-17T10:00:00Z', gram_price_piasters: { '24': 600_000, '21': 525_000, '18': 450_000 } }
    },
  })
  const send = (method: 'get' | 'post' | 'patch' | 'delete', path = '', body?: object, token = 'shop') =>
    request(app)[method](`/shops/me/products${path}`).set('Authorization', `Bearer ${token}`).send(body)
  return { send, products }
}

describe('productPricePiasters (checked by hand)', () => {
  it.each([
    ['per_piece', 10_000, 4_210_000],
    ['per_gram', 5000, 4_240_000],
    ['percent', 2, 4_284_000],
  ] as const)('%s %d', (type, value, expected) => {
    expect(productPricePiasters(8, 21, 600_000, { type, value })).toBe(expected)
  })
})

describe('/shops/me/products', () => {
  it('adds a product and lists it with the live price', async () => {
    const { send } = setup()
    const created = await send('post', '', coin)

    expect(created.status).toBe(201)
    expect(created.body).toEqual({ ...coin, image_url: null, id: created.body.id, price_piasters: 4_284_000, is_estimate: true })
    expect((await send('get')).body).toEqual([created.body])
  })

  it('uses the running offer', async () => {
    expect((await setup({ offer: true }).send('post', '', coin)).body.price_piasters).toBe(4_242_000)
  })

  it.each([{ premium: false }, { noPrice: true }])('price is null with %o', async (options) => {
    const res = await setup(options).send('post', '', coin)
    expect(res.status).toBe(201)
    expect(res.body.price_piasters).toBeNull()
  })

  it('edits only the sent fields, and deletes', async () => {
    const { send } = setup()
    const { id } = (await send('post', '', coin)).body

    const edited = await send('patch', `/${id}`, { weight_g: 4 })
    expect(edited.body).toMatchObject({ name: 'Coin', weight_g: 4, price_piasters: 2_142_000 })
    expect((await send('delete', `/${id}`)).status).toBe(204)
    expect((await send('get')).body).toEqual([])
  })

  it('another shop cannot see, edit or delete my product', async () => {
    const { send, products } = setup()
    const { id } = (await send('post', '', coin)).body

    expect((await send('get', '', undefined, 'other')).body).toEqual([])
    expect((await send('patch', `/${id}`, { name: 'x' }, 'other')).status).toBe(404)
    expect((await send('delete', `/${id}`, undefined, 'other')).status).toBe(404)
    expect(products.rows.get(id)?.name).toBe('Coin')
  })

  it('404 for an id that is not a uuid', async () => {
    expect((await setup().send('delete', '/abc')).status).toBe(404)
  })

  it.each([{ ...coin, karat: 22 }, { ...coin, weight_g: 0 }, { ...coin, weight_g: 1.0005 }, { ...coin, name: ' ' }, {}])(
    '400 for %o',
    async (body) => {
      expect((await setup().send('post', '', body)).status).toBe(400)
    },
  )

  it('400 for an empty PATCH', async () => {
    expect((await setup().send('patch', `/${randomUUID()}`, {})).status).toBe(400)
  })

  it('403 for a customer or a shop that is not approved', async () => {
    expect((await setup().send('get', '', undefined, 'customer')).status).toBe(403)
    expect((await setup({ status: 'pending' }).send('post', '', coin)).status).toBe(403)
  })
})

describe('B7: product price with the effective premium, 3 types x running / finished / no offer (checked by hand)', () => {
  // 8 g of 21K = 4200000 of gold.
  it.each([
    ['per_piece', 10_000, 4_000, 'running', 4_204_000],
    ['per_piece', 10_000, 4_000, 'finished', 4_210_000],
    ['per_piece', 10_000, 4_000, 'none', 4_210_000],
    ['per_gram', 5000, 3000, 'running', 4_224_000],
    ['per_gram', 5000, 3000, 'finished', 4_240_000],
    ['per_gram', 5000, 3000, 'none', 4_240_000],
    ['percent', 2, 1, 'running', 4_242_000],
    ['percent', 2, 1, 'finished', 4_284_000],
    ['percent', 2, 1, 'none', 4_284_000],
  ] as const)('%s base %d offer %d, %s = %d', (type, baseValue, offerValue, state, expected) => {
    const window =
      state === 'none'
        ? null
        : {
            premium_type: type,
            premium_value: offerValue,
            starts_at: '2000-01-01T00:00:00Z',
            ends_at: state === 'finished' ? '2026-12-01T00:00:00Z' : '2100-01-01T00:00:00Z',
          }
    const premium = effectivePremium({ type, value: baseValue }, window, new Date('2026-12-17T10:00:00Z'))
    expect(premium).not.toBeNull()
    expect(productPricePiasters(8, 21, 600_000, premium!)).toBe(expected)
  })
})
describe('product photos', () => {
  it('stores image_path of the owner and returns image_url only', async () => {
    const { send } = setup()
    const res = await send('post', '', { ...coin, image_path: `${OWNER}/p1.webp` })
    expect(res.status).toBe(201)
    expect(res.body.image_url).toContain(`${OWNER}/p1.webp`)
    expect(res.body).not.toHaveProperty('image_path')
    expect((await send('post', '', { ...coin, image_path: `${OTHER_OWNER}/p1.webp` })).status).toBe(400)
    const patched = await send('patch', `/${res.body.id}`, { image_path: null })
    expect(patched.status).toBe(200)
    expect(patched.body.image_url).toBeNull()
  })
})
