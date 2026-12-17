import { randomUUID } from 'node:crypto'
import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import type { OfferRow, OffersRepo } from '../src/db/offers.js'
import { isOfferRunning } from '../src/domain/offers.js'
import type { TokenVerifier } from '../src/services/auth.js'
import { fakeShopsRepo, shopRow } from './helpers/fakeShopsRepo.js'

// W4 (T9): temporary offers.

const OWNER = '00000000-0000-4000-8000-00000000000a'
const CUSTOMER = '00000000-0000-4000-8000-00000000000b'
const OTHER_OWNER = '00000000-0000-4000-8000-00000000000c'

const verifyToken: TokenVerifier = async (token) => {
  if (token === 'shop') return { id: OWNER, role: 'shop' }
  if (token === 'other') return { id: OTHER_OWNER, role: 'shop' }
  if (token === 'customer') return { id: CUSTOMER, role: 'individual' }
  return null
}

function fakeOffersRepo() {
  const rows = new Map<string, OfferRow>()
  const repo: OffersRepo = {
    async find(tenantId) {
      return rows.get(tenantId) ?? null
    },
    async insert(tenantId, fields) {
      if (rows.has(tenantId)) return null
      const row = { ...fields, id: randomUUID() }
      rows.set(tenantId, row)
      return row
    },
    async remove(tenantId, id) {
      return rows.get(tenantId)?.id === id && rows.delete(tenantId)
    },
  }
  return { repo, rows }
}

const inOneHour = () => new Date(Date.now() + 3_600_000).toISOString()
const offer = (premium_value = 3000) => ({ title: 'Weekend', premium_value, ends_at: inOneHour() })

function setup(options: { status?: 'approved' | 'pending'; premium?: number | null } = {}) {
  const premium = options.premium === undefined ? 5000 : options.premium
  const shop = shopRow(OWNER, {
    status: options.status ?? 'approved',
    premium_type: premium === null ? null : 'per_gram',
    premium_value: premium,
  })
  const otherShop = shopRow(OTHER_OWNER, { status: 'approved', premium_type: 'per_gram', premium_value: 5000 })
  const offers = fakeOffersRepo()
  const app = createApp({ verifyToken, shopsRepo: fakeShopsRepo([shop, otherShop]).repo, offersRepo: offers.repo })
  const send = (method: 'get' | 'post' | 'delete', path: string, token = 'shop', body?: object) =>
    request(app)[method](path).set('Authorization', `Bearer ${token}`).send(body)
  return { shop, offers, send }
}

describe('/shops/me/offers', () => {
  it('starts an offer with the shop premium type and lists it as active', async () => {
    const { send } = setup()
    const created = await send('post', '/shops/me/offers', 'shop', offer())

    expect(created.status).toBe(201)
    expect(created.body).toMatchObject({ title: 'Weekend', premium_type: 'per_gram', premium_value: 3000, active: true })
    expect((await send('get', '/shops/me/offers')).body).toEqual([created.body])
  })

  it.each([5000, 6000])('400 when the offer %i is not lower than the premium 5000', async (value) => {
    const { send, offers } = setup()
    expect((await send('post', '/shops/me/offers', 'shop', offer(value))).status).toBe(400)
    expect(offers.rows.size).toBe(0)
  })

  it('400 when ends_at is in the past', async () => {
    const { send } = setup()
    const res = await send('post', '/shops/me/offers', 'shop', { ...offer(), ends_at: '2020-01-01T00:00:00Z' })
    expect(res.status).toBe(400)
  })

  it('409 premium_not_set without a premium', async () => {
    const { send } = setup({ premium: null })
    const res = await send('post', '/shops/me/offers', 'shop', offer())
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('premium_not_set')
  })

  it('409 while another offer is running, and replaces a finished one', async () => {
    const { send, offers, shop } = setup()
    await send('post', '/shops/me/offers', 'shop', offer())
    expect((await send('post', '/shops/me/offers', 'shop', offer(1000))).status).toBe(409)

    offers.rows.get(shop.id)!.ends_at = '2020-01-01T00:00:00Z'
    expect((await send('get', '/shops/me/offers')).body[0].active).toBe(false)
    expect((await send('post', '/shops/me/offers', 'shop', offer(1000))).status).toBe(201)
  })

  it('a shop cannot see or end another shop offer', async () => {
    const { send, offers } = setup()
    const { body } = await send('post', '/shops/me/offers', 'shop', offer())

    expect((await send('get', '/shops/me/offers', 'other')).body).toEqual([])
    expect((await send('delete', `/shops/me/offers/${body.id}`, 'other')).status).toBe(404)
    expect(offers.rows.size).toBe(1)
    expect((await send('delete', `/shops/me/offers/${body.id}`)).status).toBe(204)
    expect((await send('delete', '/shops/me/offers/not-an-id')).status).toBe(404)
  })

  it('403 for a customer and for a shop that is not approved', async () => {
    expect((await setup().send('post', '/shops/me/offers', 'customer', offer())).status).toBe(403)
    expect((await setup({ status: 'pending' }).send('post', '/shops/me/offers', 'shop', offer())).status).toBe(403)
  })
})

describe('isOfferRunning', () => {
  const window = { premium_type: 'percent', premium_value: 2, starts_at: '2026-12-17T10:00:00Z', ends_at: '2026-12-18T10:00:00Z' } as const
  const base = { type: 'percent', value: 3 } as const

  it.each([
    ['2026-12-17T09:59:59Z', false],
    ['2026-12-17T10:00:00Z', true],
    ['2026-12-18T09:59:59Z', true],
    ['2026-12-18T10:00:00Z', false],
  ])('at %s is %s', (now, expected) => {
    expect(isOfferRunning(window, base, new Date(now))).toBe(expected)
  })

  it('is ignored after the shop changes its premium type or lowers it', () => {
    const now = new Date('2026-12-17T12:00:00Z')
    expect(isOfferRunning(window, { type: 'per_gram', value: 3000 }, now)).toBe(false)
    expect(isOfferRunning(window, { type: 'percent', value: 2 }, now)).toBe(false)
    expect(isOfferRunning(window, null, now)).toBe(false)
  })
})

describe('shop_offers table', () => {
  it('has RLS, one offer per shop and no app writes', async () => {
    const db = new PGlite()
    const dir = new URL('../../../supabase/migrations/', import.meta.url)
    await db.exec(readFileSync(new URL('./rls/supabase-stub.sql', import.meta.url), 'utf8'))
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
      await db.exec(readFileSync(new URL(file, dir), 'utf8'))
    }
    for (const id of [OWNER, CUSTOMER]) await db.query('insert into auth.users (id) values ($1)', [id])
    const { rows } = await db.query<{ id: string }>(
      `insert into public.shops (owner_id, name, address, phone, license_path) values ($1, 'S', 'A', '0100', 'x') returning id`,
      [OWNER],
    )
    const add = () =>
      db.query(
        `insert into public.shop_offers (tenant_id, title, premium_type, premium_value, ends_at)
         values ($1, 'T', 'percent', 1, now() + interval '1 day')`,
        [rows[0]!.id],
      )
    await add()
    await expect(add()).rejects.toThrow(/unique/)

    const as = async (userId: string, sql: string) => {
      await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId])
      await db.exec('set role authenticated')
      try {
        return (await db.query(sql)).rows
      } finally {
        await db.exec('reset role')
      }
    }
    expect(await as(OWNER, 'select title from public.shop_offers')).toEqual([{ title: 'T' }])
    expect(await as(CUSTOMER, 'select title from public.shop_offers')).toEqual([])
    await expect(as(OWNER, 'delete from public.shop_offers')).rejects.toThrow(/permission denied/)
    await db.close()
  }, 60_000)
})
