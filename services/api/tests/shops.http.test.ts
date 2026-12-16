import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { USER_A, USER_B, verifyToken } from './helpers/fakeVaultRepo.js'
import { fakeShopsRepo, shopRow } from './helpers/fakeShopsRepo.js'

const AUTH = 'Bearer a'
const AUTH_B = 'Bearer b'

function appWith(initial = [] as ReturnType<typeof shopRow>[]) {
  const shops = fakeShopsRepo(initial)
  return { app: createApp({ verifyToken, shopsRepo: shops.repo }), shops }
}

const body = (ownerId: string) => ({
  name: 'Gold House',
  address: '5 Main St, Cairo',
  phone: '01012345678',
  license_path: `${ownerId}/license.jpg`,
})

describe('POST /shops', () => {
  it('401 without a token', async () => {
    const { app } = appWith()
    expect((await request(app).post('/shops').send(body(USER_A))).status).toBe(401)
  })

  it('201 creates a pending shop for the signed-in user, without owner_id in the answer', async () => {
    const { app, shops } = appWith()
    const res = await request(app).post('/shops').set('Authorization', AUTH).send(body(USER_A))

    expect(res.status).toBe(201)
    expect(res.body).toMatchObject({ name: 'Gold House', status: 'pending', premium: null })
    expect(res.body).not.toHaveProperty('owner_id')
    expect(shops.rows.get(USER_A)?.status).toBe('pending')
  })

  it('ignores owner_id and status sent by the client', async () => {
    const { app, shops } = appWith()
    const res = await request(app)
      .post('/shops')
      .set('Authorization', AUTH)
      .send({ ...body(USER_A), owner_id: USER_B, status: 'approved' })

    expect(res.status).toBe(201)
    expect(res.body.status).toBe('pending')
    expect(shops.rows.has(USER_B)).toBe(false)
  })

  it('400 for a license_path in another user folder', async () => {
    const { app } = appWith()
    const res = await request(app).post('/shops').set('Authorization', AUTH).send(body(USER_B))

    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('validation_failed')
  })

  it('400 when a required field is missing', async () => {
    const { app } = appWith()
    const { phone: _phone, ...rest } = body(USER_A)

    expect((await request(app).post('/shops').set('Authorization', AUTH).send(rest)).status).toBe(400)
  })

  it('409 when the user already has a shop', async () => {
    const { app } = appWith([shopRow(USER_A)])
    const res = await request(app).post('/shops').set('Authorization', AUTH).send(body(USER_A))

    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('conflict')
  })
})

describe('GET /shops/me', () => {
  it('401 without a token', async () => {
    const { app } = appWith()
    expect((await request(app).get('/shops/me')).status).toBe(401)
  })

  it('404 when the user has no shop', async () => {
    const { app } = appWith()
    expect((await request(app).get('/shops/me').set('Authorization', AUTH)).status).toBe(404)
  })

  it('200 returns only my shop, never the shop of another user', async () => {
    const { app } = appWith([shopRow(USER_A, { name: 'Mine' }), shopRow(USER_B, { name: 'Theirs' })])
    const res = await request(app).get('/shops/me').set('Authorization', AUTH)

    expect(res.status).toBe(200)
    expect(res.body.name).toBe('Mine')
    expect(res.body).not.toHaveProperty('owner_id')
  })

  it('user B does not see the shop of user A', async () => {
    const { app } = appWith([shopRow(USER_A)])
    expect((await request(app).get('/shops/me').set('Authorization', AUTH_B)).status).toBe(404)
  })
})

describe('PATCH /shops/me', () => {
  it('401 without a token', async () => {
    const { app } = appWith()
    expect((await request(app).patch('/shops/me').send({ name: 'X' })).status).toBe(401)
  })

  it('200 edits a pending shop', async () => {
    const { app } = appWith([shopRow(USER_A)])
    const res = await request(app).patch('/shops/me').set('Authorization', AUTH).send({ name: 'New name' })

    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ name: 'New name', status: 'pending' })
  })

  it('200 a rejected shop goes back to pending', async () => {
    const { app } = appWith([shopRow(USER_A, { status: 'rejected', rejection_reason: 'Unclear license' })])
    const res = await request(app).patch('/shops/me').set('Authorization', AUTH).send({ phone: '0100' })

    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ status: 'pending', rejection_reason: null })
  })

  it.each(['approved', 'suspended'] as const)('409 for a %s shop', async (status) => {
    const { app } = appWith([shopRow(USER_A, { status })])
    const res = await request(app).patch('/shops/me').set('Authorization', AUTH).send({ name: 'X' })

    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('conflict')
  })

  it('404 when the user has no shop', async () => {
    const { app } = appWith()
    expect((await request(app).patch('/shops/me').set('Authorization', AUTH).send({ name: 'X' })).status).toBe(404)
  })

  it('400 for an empty body, and for status sent alone', async () => {
    const { app } = appWith([shopRow(USER_A)])

    expect((await request(app).patch('/shops/me').set('Authorization', AUTH).send({})).status).toBe(400)
    expect((await request(app).patch('/shops/me').set('Authorization', AUTH).send({ status: 'approved' })).status).toBe(400)
  })

  it('400 for a license_path outside my folder', async () => {
    const { app } = appWith([shopRow(USER_A)])
    const res = await request(app).patch('/shops/me').set('Authorization', AUTH).send({ license_path: `${USER_B}/x.jpg` })

    expect(res.status).toBe(400)
  })

  it('does not change the shop of another user', async () => {
    const { app, shops } = appWith([shopRow(USER_A), shopRow(USER_B)])
    await request(app).patch('/shops/me').set('Authorization', AUTH).send({ name: 'Changed' })

    expect(shops.rows.get(USER_B)?.name).toBe('Gold House')
  })
})