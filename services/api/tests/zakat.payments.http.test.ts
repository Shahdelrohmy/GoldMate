import request from 'supertest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app.js'
import type { VaultRepo } from '../src/db/vault.js'
import { todayInEgypt } from '../src/services/vaultInput.js'
import { fakeVaultRepo, USER_A, USER_B, verifyToken } from './helpers/fakeVaultRepo.js'
import { fakeZakatRepo } from './helpers/fakeZakatRepo.js'

const PRICE = { ounceUsd: 3650, usdEgp: 54.693 }
const SETTINGS = { zakat_nisab_g: 85, zakat_rate: 0.025 }
const AUTH = 'Bearer a'

function vaultWith(price: typeof PRICE | null = PRICE): VaultRepo {
  const base = fakeVaultRepo({ price })
  return { ...base, setting: async (key: string) => (SETTINGS as Record<string, unknown>)[key] ?? null }
}

function appWith(vaultRepo: VaultRepo, zakat = fakeZakatRepo()) {
  return { app: createApp({ verifyToken, vaultRepo, zakatRepo: zakat.repo }), zakat }
}

function dayOffset(days: number): string {
  const d = new Date(`${todayInEgypt()}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

const BAR = {
  piece_type: 'bar' as const,
  karat: 24 as const,
  weight_g: 90,
  price_piasters: 1,
  making_charge_piasters: null,
  purchased_on: '2026-06-15',
  shop_name: null,
  invoice_image_path: null,
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('POST /zakat/payments', () => {
  it('401 without a token', async () => {
    const { app } = appWith(vaultWith())
    const res = await request(app).post('/zakat/payments').send({ paid_on: dayOffset(0), amount_piasters: 100 })

    expect(res.status).toBe(401)
  })

  it('201 saves the payment for the signed-in user and returns last_paid_on', async () => {
    const { app, zakat } = appWith(vaultWith())
    const paidOn = dayOffset(-1)

    const res = await request(app)
      .post('/zakat/payments')
      .set('Authorization', AUTH)
      .send({ paid_on: paidOn, amount_piasters: 150000 })

    expect(res.status).toBe(201)
    expect(res.body.last_paid_on).toBe(paidOn)
    expect(zakat.payments).toEqual([{ userId: USER_A, paidOn, amountPiasters: 150000 }])
  })

  it('today is allowed', async () => {
    const { app } = appWith(vaultWith())
    const res = await request(app)
      .post('/zakat/payments')
      .set('Authorization', AUTH)
      .send({ paid_on: dayOffset(0), amount_piasters: 100 })

    expect(res.status).toBe(201)
  })

  it('400 for a date in the future, and nothing is saved', async () => {
    const { app, zakat } = appWith(vaultWith())
    const res = await request(app)
      .post('/zakat/payments')
      .set('Authorization', AUTH)
      .send({ paid_on: dayOffset(1), amount_piasters: 100 })

    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('validation_failed')
    expect(zakat.payments).toEqual([])
  })

  it.each([
    ['zero', 0],
    ['negative', -5],
    ['a decimal', 10.5],
    ['text', '100'],
  ])('400 when the amount is %s, and nothing is saved', async (_name, amount) => {
    const { app, zakat } = appWith(vaultWith())
    const res = await request(app)
      .post('/zakat/payments')
      .set('Authorization', AUTH)
      .send({ paid_on: dayOffset(0), amount_piasters: amount })

    expect(res.status).toBe(400)
    expect(zakat.payments).toEqual([])
  })

  it.each([
    ['missing date', { amount_piasters: 100 }],
    ['missing amount', { paid_on: '2026-12-01' }],
    ['not a real date', { paid_on: '2026-02-31', amount_piasters: 100 }],
  ])('400 for %s', async (_name, body) => {
    const { app, zakat } = appWith(vaultWith())
    const res = await request(app).post('/zakat/payments').set('Authorization', AUTH).send(body)

    expect(res.status).toBe(400)
    expect(zakat.payments).toEqual([])
  })

  it('a user_id sent in the body is ignored: the token user is used', async () => {
    const { app, zakat } = appWith(vaultWith())
    const res = await request(app)
      .post('/zakat/payments')
      .set('Authorization', AUTH)
      .send({ paid_on: dayOffset(0), amount_piasters: 100, user_id: USER_B })

    expect(res.status).toBe(201)
    expect(zakat.payments.map((p) => p.userId)).toEqual([USER_A])
  })

  it('404 price_unavailable, and nothing is saved', async () => {
    const { app, zakat } = appWith(vaultWith(null))
    const res = await request(app)
      .post('/zakat/payments')
      .set('Authorization', AUTH)
      .send({ paid_on: dayOffset(0), amount_piasters: 100 })

    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('price_unavailable')
    expect(zakat.payments).toEqual([])
  })

  it('the payment does not change the hawl', async () => {
    const vault = vaultWith()
    await vault.insert(USER_A, BAR)
    const { app } = appWith(vault)

    const before = await request(app).get('/zakat/status').set('Authorization', AUTH)
    const res = await request(app)
      .post('/zakat/payments')
      .set('Authorization', AUTH)
      .send({ paid_on: dayOffset(0), amount_piasters: 100 })

    expect(res.body.hawl_start_gregorian).toBe(before.body.hawl_start_gregorian)
    expect(res.body.hawl_end_gregorian).toBe(before.body.hawl_end_gregorian)
  })
})