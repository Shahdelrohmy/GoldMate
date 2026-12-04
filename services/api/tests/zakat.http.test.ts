import request from 'supertest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app.js'
import type { VaultRepo } from '../src/db/vault.js'
import { fakeVaultRepo, USER_A, verifyToken } from './helpers/fakeVaultRepo.js'
import { fakeZakatRepo } from './helpers/fakeZakatRepo.js'

// 3650 USD per ounce x 54.693 EGP per USD = 641823 piasters per gram of 24K.
const PRICE = { ounceUsd: 3650, usdEgp: 54.693 }
const SETTINGS = { zakat_nisab_g: 85, zakat_rate: 0.025 }
const AUTH = 'Bearer a'

// The fake vault answers every setting with one value, so it is wrapped to answer by key.
function vaultWith(settings: Record<string, unknown> = SETTINGS, price: typeof PRICE | null = PRICE): VaultRepo {
  const base = fakeVaultRepo({ price })
  return { ...base, setting: async (key: string) => settings[key] ?? null }
}

function appWith(vaultRepo: VaultRepo, zakat = fakeZakatRepo()) {
  return { app: createApp({ verifyToken, vaultRepo, zakatRepo: zakat.repo }), zakat }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('GET /zakat/status', () => {
  it('401 without a token', async () => {
    const { app } = appWith(vaultWith())
    const res = await request(app).get('/zakat/status')

    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('unauthorized')
  })

  it('200 with the contract fields, and the hawl is saved', async () => {
    const vault = vaultWith()
    await vault.insert(USER_A, {
      piece_type: 'bar',
      karat: 24,
      weight_g: 90,
      price_piasters: 1,
      making_charge_piasters: null,
      purchased_on: '2026-06-15',
      shop_name: null,
      invoice_image_path: null,
    })
    const { app, zakat } = appWith(vault)

    const res = await request(app).get('/zakat/status').set('Authorization', AUTH)

    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({
      pure_weight_g: 90,
      nisab_g: 85,
      rate_pct: 2.5,
      above_nisab: true,
      hawl_start_gregorian: '2026-06-15',
      hawl_start_hijri: '1447-12-29',
      hawl_end_gregorian: '2027-06-04',
      hawl_end_hijri: '1448-12-29',
      disclaimer: 'This is a calculation aid, not a fatwa.',
      is_estimate: true,
    })
    expect(typeof res.body.days_remaining).toBe('number')
    expect(typeof res.body.is_due).toBe('boolean')
    expect(zakat.writes).toEqual([{ userId: USER_A, hawlStartOn: '2026-06-15' }])
  })

  it('an empty Vault is a 200 below the nisab, not an error', async () => {
    const { app, zakat } = appWith(vaultWith())
    const res = await request(app).get('/zakat/status').set('Authorization', AUTH)

    expect(res.status).toBe(200)
    expect(res.body.above_nisab).toBe(false)
    expect(res.body.hawl_start_gregorian).toBeNull()
    expect(zakat.writes).toEqual([])
  })

  it('404 price_unavailable without a price', async () => {
    const { app } = appWith(vaultWith(SETTINGS, null))
    const res = await request(app).get('/zakat/status').set('Authorization', AUTH)

    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('price_unavailable')
  })

  it('500 internal_error when the nisab setting is missing (never guessed)', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { app } = appWith(vaultWith({ zakat_rate: 0.025 }))
    const res = await request(app).get('/zakat/status').set('Authorization', AUTH)

    expect(res.status).toBe(500)
    expect(res.body.error.code).toBe('internal_error')
  })
})