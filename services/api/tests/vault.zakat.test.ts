import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app.js'
import type { VaultRepo } from '../src/db/vault.js'
import { todayInEgypt } from '../src/services/vaultInput.js'
import { fakeVaultRepo, USER_A, verifyToken } from './helpers/fakeVaultRepo.js'
import { fakeZakatRepo } from './helpers/fakeZakatRepo.js'

// A change in the Vault starts or resets the hawl (F-14).
const SETTINGS = { zakat_nisab_g: 85, zakat_rate: 0.025 }
const bar = { piece_type: 'bar', karat: 24, weight_g: 90, price_piasters: 1, purchased_on: '2026-06-15' }

// The fake vault answers every setting with one value, so it is wrapped to answer by key.
function vaultWith(): VaultRepo {
  return { ...fakeVaultRepo(), setting: async (key: string) => (SETTINGS as Record<string, unknown>)[key] ?? null }
}

function setup() {
  const zakat = fakeZakatRepo()
  const app = createApp({ verifyToken, vaultRepo: vaultWith(), zakatRepo: zakat.repo })
  const as = (method: 'post' | 'patch' | 'delete', url: string) => request(app)[method](url).set('Authorization', 'Bearer a')
  return { zakat, as }
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Vault changes and the hawl', () => {
  it('adding pieces up to the nisab starts the hawl', async () => {
    const { zakat, as } = setup()

    const res = await as('post', '/vault/records').send(bar)

    expect(res.status).toBe(201)
    expect(zakat.writes).toEqual([{ userId: USER_A, hawlStartOn: '2026-06-15' }])
  })

  it('deleting the pieces resets the hawl', async () => {
    const { zakat, as } = setup()
    const { body } = await as('post', '/vault/records').send(bar)

    const res = await as('delete', `/vault/records/${body.id}`)

    expect(res.status).toBe(204)
    expect(zakat.writes).toEqual([
      { userId: USER_A, hawlStartOn: '2026-06-15' },
      { userId: USER_A, hawlStartOn: null },
    ])
  })

  it('adding the pieces again after a reset starts the hawl today, not on the old date', async () => {
    const { zakat, as } = setup()
    const { body } = await as('post', '/vault/records').send(bar)
    await as('delete', `/vault/records/${body.id}`)

    await as('post', '/vault/records').send(bar)

    expect(zakat.writes.at(-1)).toEqual({ userId: USER_A, hawlStartOn: todayInEgypt() })
  })

  it('editing a piece so the weight falls below the nisab resets the hawl', async () => {
    const { zakat, as } = setup()
    const { body } = await as('post', '/vault/records').send(bar)

    const res = await as('patch', `/vault/records/${body.id}`).send({ weight_g: 10 })

    expect(res.status).toBe(200)
    expect(zakat.writes.at(-1)).toEqual({ userId: USER_A, hawlStartOn: null })
  })

  it('an edit that keeps the holdings above the nisab writes nothing more', async () => {
    const { zakat, as } = setup()
    const { body } = await as('post', '/vault/records').send(bar)

    await as('patch', `/vault/records/${body.id}`).send({ shop_name: 'Shop' })

    expect(zakat.writes).toHaveLength(1)
  })

  it('a zakat failure is only logged: the Vault change still succeeds', async () => {
    const { zakat, as } = setup()
    zakat.repo.getHawl = async () => {
      throw new Error('Database unavailable')
    }

    const res = await as('post', '/vault/records').send(bar)

    expect(res.status).toBe(201)
    expect(console.error).toHaveBeenCalledWith('Could not refresh the zakat hawl after a Vault change')
  })
})