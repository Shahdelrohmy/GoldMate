import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app.js'
import { fakeAccountRepo } from './helpers/fakeAccountRepo.js'
import { fakeConsentsRepo } from './helpers/fakeConsentsRepo.js'
import { USER_A, verifyToken } from './helpers/fakeVaultRepo.js'

function setup(options: Parameters<typeof fakeAccountRepo>[0] = {}) {
  const account = fakeAccountRepo(options)
  const consents = fakeConsentsRepo()
  const app = createApp({ verifyToken, accountRepo: account.repo, consentsRepo: consents.repo })
  return { app, account, consents }
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
})

describe('GET /me/export', () => {
  it('needs a token', async () => {
    const { app } = setup()
    expect((await request(app).get('/me/export')).status).toBe(401)
  })

  it('returns my data and the full consent history', async () => {
    const { app } = setup({
      data: {
        [USER_A]: { profile: { id: USER_A }, gold_records: [{ id: 'r1' }], zakat_state: null, zakat_payments: [] },
      },
    })
    await request(app).post('/me/consents').set('Authorization', 'Bearer a').send({ consent_type: 'privacy', granted: true })
    await request(app).post('/me/consents').set('Authorization', 'Bearer a').send({ consent_type: 'privacy', granted: false })

    const res = await request(app).get('/me/export').set('Authorization', 'Bearer a')

    expect(res.status).toBe(200)
    expect(res.body.profile).toEqual({ id: USER_A })
    expect(res.body.gold_records).toEqual([{ id: 'r1' }])
    expect(res.body.consents.map((c: { granted: boolean }) => c.granted)).toEqual([true, false])
    expect(typeof res.body.exported_at).toBe('string')
  })

  it("does not return another user's consents", async () => {
    const { app } = setup()
    await request(app).post('/me/consents').set('Authorization', 'Bearer b').send({ consent_type: 'privacy', granted: true })

    const res = await request(app).get('/me/export').set('Authorization', 'Bearer a')

    expect(res.body.consents).toEqual([])
  })
})

describe('DELETE /me', () => {
  it('needs a token', async () => {
    const { app, account } = setup()
    expect((await request(app).delete('/me')).status).toBe(401)
    expect(account.calls).toEqual([])
  })

  it('deletes the images first, then the user', async () => {
    const { app, account } = setup()
    const res = await request(app).delete('/me').set('Authorization', 'Bearer a')

    expect(res.status).toBe(204)
    expect(account.calls).toEqual([`removeInvoices:${USER_A}`, `removeLicenses:${USER_A}`, `deleteUser:${USER_A}`])
  })

  it('keeps the user when the images cannot be deleted', async () => {
    const { app, account } = setup({ failInvoices: true })
    const res = await request(app).delete('/me').set('Authorization', 'Bearer a')

    expect(res.status).toBe(500)
    expect(res.body.error.code).toBe('internal_error')
    expect(account.calls).toEqual([])
  })
})
