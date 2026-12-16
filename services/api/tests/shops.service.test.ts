import { describe, expect, it } from 'vitest'
import { getMyShop, registerShop, updateMyShop } from '../src/services/shops.js'
import { parseShopInput } from '../src/services/shopsInput.js'
import { fakeShopsRepo, shopRow } from './helpers/fakeShopsRepo.js'

const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'

const input = parseShopInput(
  { name: 'Gold House', address: '5 Main St, Cairo', phone: '01012345678', license_path: `${A}/license.jpg` },
  A,
)

describe('registerShop', () => {
  it('creates a pending shop and answers in the Shop shape (no owner_id)', async () => {
    const { repo, rows } = fakeShopsRepo()
    const shop = await registerShop(repo, A, input)

    expect(shop).toMatchObject({ name: 'Gold House', status: 'pending', rejection_reason: null, premium: null })
    expect(shop).not.toHaveProperty('owner_id')
    expect(rows.get(A)?.status).toBe('pending')
  })

  it('409 conflict when the user already has a shop', async () => {
    const { repo } = fakeShopsRepo([shopRow(A)])

    await expect(registerShop(repo, A, input)).rejects.toMatchObject({ status: 409, code: 'conflict' })
  })

  it('409 conflict when the database says the shop already exists (two requests at once)', async () => {
    const { repo } = fakeShopsRepo()
    const racing = { ...repo, insert: async () => null }

    await expect(registerShop(racing, A, input)).rejects.toMatchObject({ status: 409, code: 'conflict' })
  })

  it("one user's shop does not block another user", async () => {
    const { repo } = fakeShopsRepo([shopRow(B)])

    await expect(registerShop(repo, A, input)).resolves.toMatchObject({ status: 'pending' })
  })
})

describe('getMyShop', () => {
  it('404 when the user has no shop', async () => {
    const { repo } = fakeShopsRepo()

    await expect(getMyShop(repo, A)).rejects.toMatchObject({ status: 404, code: 'not_found' })
  })

  it('returns my shop with its status and rejection reason', async () => {
    const { repo } = fakeShopsRepo([shopRow(A, { status: 'rejected', rejection_reason: 'License is not clear' })])

    expect(await getMyShop(repo, A)).toMatchObject({ status: 'rejected', rejection_reason: 'License is not clear' })
  })

  it('answers the premium as { type, value } once it is set', async () => {
    const { repo } = fakeShopsRepo([shopRow(A, { status: 'approved', premium_type: 'percent', premium_value: 2.5 })])

    expect(await getMyShop(repo, A)).toMatchObject({ premium: { type: 'percent', value: 2.5 } })
  })

  it('never returns the shop of another user', async () => {
    const { repo } = fakeShopsRepo([shopRow(B, { name: 'Other Shop' })])

    await expect(getMyShop(repo, A)).rejects.toMatchObject({ status: 404 })
  })
})

describe('updateMyShop', () => {
  it('changes only the sent fields of a pending shop', async () => {
    const { repo } = fakeShopsRepo([shopRow(A)])
    const shop = await updateMyShop(repo, A, { phone: '0100' })

    expect(shop).toMatchObject({ phone: '0100', name: 'Gold House', status: 'pending' })
  })

  it('a rejected shop goes back to pending and the rejection reason is cleared', async () => {
    const { repo } = fakeShopsRepo([shopRow(A, { status: 'rejected', rejection_reason: 'License is not clear' })])
    const shop = await updateMyShop(repo, A, { license_path: `${A}/new.png` })

    expect(shop).toMatchObject({ status: 'pending', rejection_reason: null, license_path: `${A}/new.png` })
  })

  it.each(['approved', 'suspended'] as const)('409 conflict for a %s shop, and nothing changes', async (status) => {
    const { repo, rows } = fakeShopsRepo([shopRow(A, { status })])

    await expect(updateMyShop(repo, A, { name: 'New' })).rejects.toMatchObject({ status: 409, code: 'conflict' })
    expect(rows.get(A)?.name).toBe('Gold House')
  })

  it('404 when the user has no shop', async () => {
    const { repo } = fakeShopsRepo()

    await expect(updateMyShop(repo, A, { name: 'New' })).rejects.toMatchObject({ status: 404, code: 'not_found' })
  })

  it('409 conflict when the shop was reviewed while it was being edited', async () => {
    const { repo } = fakeShopsRepo([shopRow(A)])
    const reviewed = { ...repo, updateOwn: async () => null }

    await expect(updateMyShop(reviewed, A, { name: 'New' })).rejects.toMatchObject({ status: 409, code: 'conflict' })
  })

  it("never touches another user's shop", async () => {
    const { repo, rows } = fakeShopsRepo([shopRow(A), shopRow(B)])

    await updateMyShop(repo, A, { name: 'Changed' })

    expect(rows.get(B)?.name).toBe('Gold House')
  })

  it('can clear the coordinates with null', async () => {
    const { repo } = fakeShopsRepo([shopRow(A, { latitude: 30, longitude: 31 })])

    expect(await updateMyShop(repo, A, { latitude: null, longitude: null })).toMatchObject({ latitude: null, longitude: null })
  })
})