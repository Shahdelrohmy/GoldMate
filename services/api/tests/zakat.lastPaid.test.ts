import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { VaultRepo } from '../src/db/vault.js'
import { getZakatStatus } from '../src/services/zakat.js'
import { fakeVaultRepo, USER_A, USER_B } from './helpers/fakeVaultRepo.js'
import { fakeZakatRepo } from './helpers/fakeZakatRepo.js'

const PRICE = { ounceUsd: 3650, usdEgp: 54.693 }
const NOW = new Date('2026-12-04T10:00:00Z')
const SETTINGS = { zakat_nisab_g: 85, zakat_rate: 0.025 }

function vaultWith(): VaultRepo {
  const base = fakeVaultRepo({ price: PRICE })
  return { ...base, setting: async (key: string) => (SETTINGS as Record<string, unknown>)[key] ?? null }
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

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('getZakatStatus: last_paid_on', () => {
  it('is null when the user never paid', async () => {
    const zakat = fakeZakatRepo()
    const status = await getZakatStatus(vaultWith(), zakat.repo, USER_A, NOW)

    expect(status.last_paid_on).toBeNull()
  })

  it('is the newest payment date', async () => {
    const zakat = fakeZakatRepo({}, [
      { userId: USER_A, paidOn: '2026-11-01', amountPiasters: 1000 },
      { userId: USER_A, paidOn: '2026-12-01', amountPiasters: 2000 },
      { userId: USER_A, paidOn: '2026-10-01', amountPiasters: 3000 },
    ])
    const status = await getZakatStatus(vaultWith(), zakat.repo, USER_A, NOW)

    expect(status.last_paid_on).toBe('2026-12-01')
  })

  it('never shows the payment of another user', async () => {
    const zakat = fakeZakatRepo({}, [{ userId: USER_B, paidOn: '2026-12-01', amountPiasters: 1000 }])
    const status = await getZakatStatus(vaultWith(), zakat.repo, USER_A, NOW)

    expect(status.last_paid_on).toBeNull()
  })

  it('a payment does not change or reset the hawl', async () => {
    const vault = vaultWith()
    await vault.insert(USER_A, BAR)
    const zakat = fakeZakatRepo()

    const before = await getZakatStatus(vault, zakat.repo, USER_A, NOW)
    await zakat.repo.addPayment(USER_A, '2026-12-03', 5000)
    const after = await getZakatStatus(vault, zakat.repo, USER_A, NOW)

    expect(after.hawl_start_gregorian).toBe(before.hawl_start_gregorian)
    expect(after.hawl_end_gregorian).toBe(before.hawl_end_gregorian)
    expect(after.last_paid_on).toBe('2026-12-03')
    expect(zakat.writes).toEqual([{ userId: USER_A, hawlStartOn: '2026-06-15' }])
  })
})