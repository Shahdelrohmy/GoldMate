import request from 'supertest'
import { beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { todayInEgypt } from '../src/services/vaultInput.js'
import { fakeVaultRepo, USER_A, USER_B, verifyToken } from './helpers/fakeVaultRepo.js'

const piece = { piece_type: 'coin', karat: 21, weight_g: 8, price_piasters: 4_000_000, purchased_on: '2026-11-01' }

let app: ReturnType<typeof createApp>
beforeEach(() => {
  app = createApp({ verifyToken, vaultRepo: fakeVaultRepo() })
})

const as = (token: 'a' | 'b') => ({
  get: (url: string) => request(app).get(url).set('Authorization', `Bearer ${token}`),
  post: (url: string) => request(app).post(url).set('Authorization', `Bearer ${token}`),
  patch: (url: string) => request(app).patch(url).set('Authorization', `Bearer ${token}`),
  delete: (url: string) => request(app).delete(url).set('Authorization', `Bearer ${token}`),
})

const add = async (body: object = piece) => (await as('a').post('/vault/records').send(body)).body

describe('/vault/records', () => {
  it('needs a token', async () => {
    expect((await request(app).get('/vault/records')).status).toBe(401)
    expect((await request(app).post('/vault/records').send(piece)).status).toBe(401)
  })

  it('adds a piece with source manual and null optional fields', async () => {
    const res = await as('a').post('/vault/records').send(piece)
    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ ...piece, source: 'manual', making_charge_piasters: null, shop_name: null, invoice_image_path: null })
    expect(res.body.id).toBeTruthy()
  })

  it('ignores source and owner_id sent by the app', async () => {
    const body = await add({ ...piece, source: 'shop_verified', owner_id: USER_B })
    expect(body.source).toBe('manual')
    expect((await as('b').get('/vault/records')).body).toEqual([])
  })

  it('lists newest purchase first', async () => {
    await add({ ...piece, purchased_on: '2026-01-01' })
    await add({ ...piece, purchased_on: '2026-06-01' })
    const res = await as('a').get('/vault/records')
    expect(res.body.map((r: { purchased_on: string }) => r.purchased_on)).toEqual(['2026-06-01', '2026-01-01'])
  })

  it.each([
    ['missing body field', { ...piece, karat: undefined }],
    ['wrong karat', { ...piece, karat: 22 }],
    ['unknown type', { ...piece, piece_type: 'ring' }],
    ['zero weight', { ...piece, weight_g: 0 }],
    ['4 decimals', { ...piece, weight_g: 1.2345 }],
    ['huge weight', { ...piece, weight_g: 1e9 }],
    ['negative price', { ...piece, price_piasters: -1 }],
    ['fractional piasters', { ...piece, price_piasters: 10.5 }],
    ['price as text', { ...piece, price_piasters: '100' }],
    ['making above price', { ...piece, making_charge_piasters: 4_000_001 }],
    ['future date', { ...piece, purchased_on: '2999-01-01' }],
    ['impossible date', { ...piece, purchased_on: '2026-02-30' }],
    ["another user's invoice", { ...piece, invoice_image_path: `${USER_B}/x.jpg` }],
    ['path escape', { ...piece, invoice_image_path: `${USER_A}/..` }],
  ])('400: %s', async (_name, body) => {
    const res = await as('a').post('/vault/records').send(body)
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('validation_failed')
  })

  it('accepts an invoice in the own folder', async () => {
    const res = await as('a').post('/vault/records').send({ ...piece, invoice_image_path: `${USER_A}/x.jpg` })
    expect(res.status).toBe(201)
  })
})

describe('/vault/records/{id}', () => {
  it('gets one record', async () => {
    const { id } = await add()
    expect((await as('a').get(`/vault/records/${id}`)).body.id).toBe(id)
  })

  it('PATCH changes only the sent fields', async () => {
    const { id } = await add({ ...piece, shop_name: 'Shop', making_charge_piasters: 100 })
    const res = await as('a').patch(`/vault/records/${id}`).send({ weight_g: 8.5 })
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ weight_g: 8.5, shop_name: 'Shop', making_charge_piasters: 100 })
  })

  it('PATCH can clear an optional field with null', async () => {
    const { id } = await add({ ...piece, shop_name: 'Shop' })
    expect((await as('a').patch(`/vault/records/${id}`).send({ shop_name: null })).body.shop_name).toBeNull()
  })

  it('PATCH rejects an empty body and a price lower than the stored making charge', async () => {
    const { id } = await add({ ...piece, making_charge_piasters: 500 })
    expect((await as('a').patch(`/vault/records/${id}`).send({})).status).toBe(400)
    expect((await as('a').patch(`/vault/records/${id}`).send({ source: 'shop_verified' })).status).toBe(400)
    expect((await as('a').patch(`/vault/records/${id}`).send({ price_piasters: 499 })).status).toBe(400)
  })

  it('deletes a record', async () => {
    const { id } = await add()
    expect((await as('a').delete(`/vault/records/${id}`)).status).toBe(204)
    expect((await as('a').get(`/vault/records/${id}`)).status).toBe(404)
    expect((await as('a').delete(`/vault/records/${id}`)).status).toBe(404)
  })

  it("user B gets 404 on user A's record, and it stays unchanged", async () => {
    const { id } = await add()
    expect((await as('b').get(`/vault/records/${id}`)).status).toBe(404)
    expect((await as('b').patch(`/vault/records/${id}`).send({ weight_g: 1 })).status).toBe(404)
    expect((await as('b').delete(`/vault/records/${id}`)).status).toBe(404)
    expect((await as('a').get(`/vault/records/${id}`)).body.weight_g).toBe(8)
  })

  it('404 for a malformed id', async () => {
    const res = await as('a').get('/vault/records/not-a-uuid')
    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('not_found')
  })
})

describe('purchase date', () => {
  it("today in Egypt is accepted, and PATCH rejects a future date", async () => {
    const { id } = await add({ ...piece, purchased_on: todayInEgypt() })
    expect(id).toBeTruthy()
    expect((await as('a').patch(`/vault/records/${id}`).send({ purchased_on: '2999-01-01' })).status).toBe(400)
  })

  it('uses the Cairo calendar day, not the UTC day', () => {
    expect(todayInEgypt(new Date('2026-12-03T22:30:00Z'))).toBe('2026-12-04')
  })
})

describe('invoice image on delete', () => {
  const withInvoice = { ...piece, invoice_image_path: `${USER_A}/x.jpg` }

  it('is deleted with the record, only when no other record uses it', async () => {
    const removedInvoices: string[] = []
    app = createApp({ verifyToken, vaultRepo: fakeVaultRepo({ removedInvoices }) })
    const first = await add(withInvoice)
    const second = await add(withInvoice)
    await as('b').delete(`/vault/records/${first.id}`).expect(404)
    await as('a').delete(`/vault/records/${first.id}`).expect(204)
    expect(removedInvoices).toEqual([])
    await as('a').delete(`/vault/records/${second.id}`).expect(204)
    expect(removedInvoices).toEqual([withInvoice.invoice_image_path])
  })

  it('a Storage failure does not undo or fail the delete', async () => {
    app = createApp({ verifyToken, vaultRepo: fakeVaultRepo({ storageFails: true }) })
    const { id } = await add(withInvoice)
    await as('a').delete(`/vault/records/${id}`).expect(204)
    await as('a').get(`/vault/records/${id}`).expect(404)
  })
})
