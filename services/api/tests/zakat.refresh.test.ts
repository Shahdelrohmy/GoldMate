import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GoldRecordFields, VaultRepo } from '../src/db/vault.js'
import { AppError } from '../src/middleware/error.js'
import { refreshHawl } from '../src/services/zakat.js'
import { fakeVaultRepo, USER_A } from './helpers/fakeVaultRepo.js'
import { fakeZakatRepo } from './helpers/fakeZakatRepo.js'

const NOW = new Date('2026-12-04T10:00:00Z')
const SETTINGS = { zakat_nisab_g: 85, zakat_rate: 0.025 }

function piece(weightG: number, purchasedOn: string): GoldRecordFields {
  return {
    piece_type: 'bar',
    karat: 24,
    weight_g: weightG,
    price_piasters: 1,
    making_charge_piasters: null,
    purchased_on: purchasedOn,
    shop_name: null,
    invoice_image_path: null,
  }
}

// The fake vault answers every setting with one value, so it is wrapped to answer by key.
// No price on purpose: refreshHawl must not need one.
function vaultWith(settings: Record<string, unknown> = SETTINGS): VaultRepo {
  const base = fakeVaultRepo({ price: null })
  return { ...base, setting: async (key: string) => settings[key] ?? null }
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('refreshHawl', () => {
  it('reaching the nisab for the first time starts the hawl on that purchase date', async () => {
    const vault = vaultWith()
    await vault.insert(USER_A, piece(50, '2026-03-01'))
    await vault.insert(USER_A, piece(40, '2026-06-15'))
    const zakat = fakeZakatRepo()

    const result = await refreshHawl(vault, zakat.repo, USER_A, NOW)

    expect(result.hawlStartOn).toBe('2026-06-15')
    expect(zakat.writes).toEqual([{ userId: USER_A, hawlStartOn: '2026-06-15' }])
  })

  it('below the nisab and no row yet: nothing is written', async () => {
    const vault = vaultWith()
    await vault.insert(USER_A, piece(40, '2026-03-01'))
    const zakat = fakeZakatRepo()

    const result = await refreshHawl(vault, zakat.repo, USER_A, NOW)

    expect(result.hawlStartOn).toBeNull()
    expect(zakat.writes).toEqual([])
  })

  it('falling below the nisab resets a running hawl', async () => {
    const vault = vaultWith()
    await vault.insert(USER_A, piece(40, '2026-03-01'))
    const zakat = fakeZakatRepo({ [USER_A]: '2026-01-10' })

    await refreshHawl(vault, zakat.repo, USER_A, NOW)

    expect(zakat.writes).toEqual([{ userId: USER_A, hawlStartOn: null }])
    expect(zakat.rows.get(USER_A)).toBeNull()
  })

  it('above the nisab again after a reset: starts today (Cairo day), not on the old purchase date', async () => {
    const vault = vaultWith()
    await vault.insert(USER_A, piece(95, '2026-03-01'))
    const zakat = fakeZakatRepo({ [USER_A]: null })

    const result = await refreshHawl(vault, zakat.repo, USER_A, new Date('2026-12-03T22:30:00Z'))

    expect(result.hawlStartOn).toBe('2026-12-04')
    expect(zakat.writes).toEqual([{ userId: USER_A, hawlStartOn: '2026-12-04' }])
  })

  it('a running hawl is kept and nothing is written', async () => {
    const vault = vaultWith()
    await vault.insert(USER_A, piece(95, '2026-06-15'))
    const zakat = fakeZakatRepo({ [USER_A]: '2026-01-10' })

    const result = await refreshHawl(vault, zakat.repo, USER_A, NOW)

    expect(result.hawlStartOn).toBe('2026-01-10')
    expect(zakat.writes).toEqual([])
  })

  it('needs no price', async () => {
    const vault = vaultWith()
    await vault.insert(USER_A, piece(95, '2026-06-15'))

    await expect(refreshHawl(vault, fakeZakatRepo().repo, USER_A, NOW)).resolves.toMatchObject({ hawlStartOn: '2026-06-15' })
  })

  it('500 when the nisab setting is missing (never guessed)', async () => {
    const error = await refreshHawl(vaultWith({}), fakeZakatRepo().repo, USER_A, NOW).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(AppError)
    expect((error as AppError).status).toBe(500)
  })
})