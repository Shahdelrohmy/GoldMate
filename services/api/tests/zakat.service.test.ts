import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GoldRecordFields, VaultRepo } from '../src/db/vault.js'
import { AppError } from '../src/middleware/error.js'
import { getZakatStatus } from '../src/services/zakat.js'
import { fakeVaultRepo, USER_A, USER_B } from './helpers/fakeVaultRepo.js'
import { fakeZakatRepo } from './helpers/fakeZakatRepo.js'

// 3650 USD per ounce x 54.693 EGP per USD = 641823 piasters per gram of 24K.
const PRICE = { ounceUsd: 3650, usdEgp: 54.693 }
const NOW = new Date('2026-12-04T10:00:00Z')

const SETTINGS = { zakat_nisab_g: 85, zakat_rate: 0.025 }

function piece(weightG: number, purchasedOn: string, karat: 24 | 21 | 18 = 24): GoldRecordFields {
  return {
    piece_type: 'bar',
    karat,
    weight_g: weightG,
    price_piasters: 1,
    making_charge_piasters: null,
    purchased_on: purchasedOn,
    shop_name: null,
    invoice_image_path: null,
  }
}

// The fake vault answers every setting with one value, so it is wrapped to answer by key.
function vaultWith(settings: Record<string, unknown> = SETTINGS, price: typeof PRICE | null = PRICE): VaultRepo {
  const base = fakeVaultRepo({ price })
  return { ...base, setting: async (key: string) => settings[key] ?? null }
}

async function errorOf(run: () => Promise<unknown>): Promise<AppError | null> {
  try {
    await run()
  } catch (error) {
    return error as AppError
  }

  return null
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('getZakatStatus: nothing in the Vault', () => {
  it('is below the nisab, with no hawl, and writes nothing', async () => {
    const zakat = fakeZakatRepo()

    expect(await getZakatStatus(vaultWith(), zakat.repo, USER_A, NOW)).toEqual({
      pure_weight_g: 0,
      nisab_g: 85,
      rate_pct: 2.5,
      above_nisab: false,
      hawl_start_gregorian: null,
      hawl_start_hijri: null,
      hawl_end_gregorian: null,
      hawl_end_hijri: null,
      days_remaining: null,
      is_due: false,
      zakat_due_piasters: null,
      last_paid_on: null,
      disclaimer: 'This is a calculation aid, not a fatwa.',
      is_estimate: true,
    })
    expect(zakat.writes).toEqual([])
  })
})

describe('getZakatStatus: the hawl', () => {
  it('first time above the nisab: starts on the purchase date and saves it', async () => {
    const vault = vaultWith()
    await vault.insert(USER_A, piece(90, '2026-06-15'))
    const zakat = fakeZakatRepo()

    expect(await getZakatStatus(vault, zakat.repo, USER_A, NOW)).toEqual({
      pure_weight_g: 90,
      nisab_g: 85,
      rate_pct: 2.5,
      above_nisab: true,
      hawl_start_gregorian: '2026-06-15',
      hawl_start_hijri: '1447-12-29',
      hawl_end_gregorian: '2027-06-04',
      hawl_end_hijri: '1448-12-29',
      days_remaining: 182,
      is_due: false,
      zakat_due_piasters: null,
      last_paid_on: null,
      disclaimer: 'This is a calculation aid, not a fatwa.',
      is_estimate: true,
    })
    expect(zakat.writes).toEqual([{ userId: USER_A, hawlStartOn: '2026-06-15' }])
  })

  it('the second call keeps the same start and writes nothing more', async () => {
    const vault = vaultWith()
    await vault.insert(USER_A, piece(90, '2026-06-15'))
    const zakat = fakeZakatRepo()

    await getZakatStatus(vault, zakat.repo, USER_A, NOW)
    const again = await getZakatStatus(vault, zakat.repo, USER_A, NOW)

    expect(again.hawl_start_gregorian).toBe('2026-06-15')
    expect(zakat.writes).toHaveLength(1)
  })

  it('a running hawl is kept even when the purchase dates say something else', async () => {
    const vault = vaultWith()
    await vault.insert(USER_A, piece(90, '2026-06-15'))
    const zakat = fakeZakatRepo({ [USER_A]: '2026-01-10' })

    const status = await getZakatStatus(vault, zakat.repo, USER_A, NOW)

    expect(status.hawl_start_gregorian).toBe('2026-01-10')
    expect(zakat.writes).toEqual([])
  })

  it('falling below the nisab resets the hawl', async () => {
    const vault = vaultWith()
    await vault.insert(USER_A, piece(70, '2026-06-15'))
    const zakat = fakeZakatRepo({ [USER_A]: '2026-01-10' })

    const status = await getZakatStatus(vault, zakat.repo, USER_A, NOW)

    expect(status.above_nisab).toBe(false)
    expect(status.hawl_start_gregorian).toBeNull()
    expect(zakat.writes).toEqual([{ userId: USER_A, hawlStartOn: null }])
    expect(zakat.rows.get(USER_A)).toBeNull()
  })

  it('above the nisab again after a reset: starts today (Cairo day), not on the old purchase date', async () => {
    const vault = vaultWith()
    await vault.insert(USER_A, piece(95, '2026-03-01'))
    const zakat = fakeZakatRepo({ [USER_A]: null })

    // 22:30 UTC on the 3rd is already the 4th in Cairo.
    const status = await getZakatStatus(vault, zakat.repo, USER_A, new Date('2026-12-03T22:30:00Z'))

    expect(status.hawl_start_gregorian).toBe('2026-12-04')
    expect(zakat.writes).toEqual([{ userId: USER_A, hawlStartOn: '2026-12-04' }])
  })

  it('the nisab is counted in pure gold: 90 g of 18K is below it', async () => {
    const vault = vaultWith()
    await vault.insert(USER_A, piece(90, '2026-06-15', 18))

    const status = await getZakatStatus(vault, fakeZakatRepo().repo, USER_A, NOW)

    expect(status.pure_weight_g).toBe(67.5)
    expect(status.above_nisab).toBe(false)
  })

  it('only the own pieces count', async () => {
    const vault = vaultWith()
    await vault.insert(USER_B, piece(200, '2026-01-01'))

    const status = await getZakatStatus(vault, fakeZakatRepo().repo, USER_A, NOW)

    expect(status.pure_weight_g).toBe(0)
    expect(status.above_nisab).toBe(false)
  })
})

describe('getZakatStatus: when the hawl is complete', () => {
  it('zakat is due: 2.5% of the current value of the pure gold', async () => {
    const vault = vaultWith()
    await vault.insert(USER_A, piece(90, '2024-06-01'))
    const zakat = fakeZakatRepo({ [USER_A]: '2025-01-01' })

    const status = await getZakatStatus(vault, zakat.repo, USER_A, NOW)

    // The hawl ended on 2025-12-21. 90 g x 6418.23 EGP x 2.5% = 14,441.02 EGP.
    expect(status.hawl_end_gregorian).toBe('2025-12-21')
    expect(status.days_remaining).toBe(0)
    expect(status.is_due).toBe(true)
    expect(status.zakat_due_piasters).toBe(1_444_102)
  })

  it('the rate comes from app_settings: 0.05 is 5%', async () => {
    const vault = vaultWith({ ...SETTINGS, zakat_rate: 0.05 })
    await vault.insert(USER_A, piece(90, '2024-06-01'))

    const status = await getZakatStatus(vault, fakeZakatRepo({ [USER_A]: '2025-01-01' }).repo, USER_A, NOW)

    expect(status.rate_pct).toBe(5)
    expect(status.zakat_due_piasters).toBe(2_888_204)
  })

  it('the nisab comes from app_settings too', async () => {
    const vault = vaultWith({ ...SETTINGS, zakat_nisab_g: 100 })
    await vault.insert(USER_A, piece(90, '2026-06-15'))

    const status = await getZakatStatus(vault, fakeZakatRepo().repo, USER_A, NOW)

    expect(status.nisab_g).toBe(100)
    expect(status.above_nisab).toBe(false)
  })
})

describe('getZakatStatus: errors', () => {
  it('404 price_unavailable without a price', async () => {
    const error = await errorOf(() => getZakatStatus(vaultWith(SETTINGS, null), fakeZakatRepo().repo, USER_A, NOW))

    expect(error?.status).toBe(404)
    expect(error?.code).toBe('price_unavailable')
  })

  it.each([
    ['missing', null],
    ['text', '85'],
    ['zero', 0],
    ['negative', -85],
  ])('500 when the nisab setting is %s (never guessed)', async (_name, nisab) => {
    const error = await errorOf(() =>
      getZakatStatus(vaultWith({ ...SETTINGS, zakat_nisab_g: nisab }), fakeZakatRepo().repo, USER_A, NOW),
    )

    expect(error?.status).toBe(500)
    expect(error?.code).toBe('internal_error')
  })

  it.each([
    ['missing', null],
    ['text', '0.025'],
    ['zero', 0],
    ['written as a percent instead of a fraction', 2.5],
  ])('500 when the rate setting is %s (never guessed)', async (_name, rate) => {
    const error = await errorOf(() =>
      getZakatStatus(vaultWith({ ...SETTINGS, zakat_rate: rate }), fakeZakatRepo().repo, USER_A, NOW),
    )

    expect(error?.status).toBe(500)
    expect(error?.code).toBe('internal_error')
  })

  it('a database error is not hidden', async () => {
    const zakat = fakeZakatRepo()
    zakat.repo.getHawl = async () => {
      throw new Error('Database unavailable')
    }

    const error = await errorOf(() => getZakatStatus(vaultWith(), zakat.repo, USER_A, NOW))

    expect(error?.message).toBe('Database unavailable')
  })
})