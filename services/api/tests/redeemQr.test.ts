import { createHash } from 'node:crypto'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import type { RedeemResult } from '../src/db/invoices.js'
import { fakeInvoicesRepo } from './helpers/fakeInvoicesRepo.js'
import { fakeShopsRepo } from './helpers/fakeShopsRepo.js'
import { fakeVaultRepo, USER_A, verifyToken } from './helpers/fakeVaultRepo.js'

// F-10: POST /vault/redeem-qr (the HTTP side; the database function is tested in redeemQr.rls.test.ts).

async function setup(status?: Exclude<RedeemResult['status'], 'ok'>) {
  const vault = fakeVaultRepo()
  const piece = await vault.insert(USER_A, {
    piece_type: 'coin',
    karat: 21,
    weight_g: 8,
    price_piasters: 100,
    making_charge_piasters: null,
    purchased_on: '2026-12-17',
    shop_name: 'Gold House',
    invoice_image_path: null,
  })
  const calls: string[][] = []
  const invoices = fakeInvoicesRepo({
    redeem: async (userId, hash) => {
      calls.push([userId, hash])
      return status ? { status } : { status: 'ok', record_id: piece.id }
    },
  })
  const app = createApp({ verifyToken, vaultRepo: vault, shopsRepo: fakeShopsRepo().repo, invoicesRepo: invoices.repo })
  const redeem = (body: object, token = 'a') => request(app).post('/vault/redeem-qr').set('Authorization', `Bearer ${token}`).send(body)
  return { redeem, calls, piece }
}

describe('POST /vault/redeem-qr', () => {
  it('201 returns the new piece and looks the token up by its hash', async () => {
    const { redeem, calls, piece } = await setup()
    const res = await redeem({ token: 'abc' })

    expect(res.status).toBe(201)
    expect(res.body.id).toBe(piece.id)
    expect(calls).toEqual([[USER_A, createHash('sha256').update('abc').digest('hex')]])
  })

  it.each([
    ['not_found', 404, 'not_found'],
    ['used', 409, 'token_used'],
    ['expired', 410, 'token_expired'],
  ] as const)('%s gives %i %s', async (status, http, code) => {
    const { redeem } = await setup(status)
    const res = await redeem({ token: 'abc' })
    expect(res.status).toBe(http)
    expect(res.body.error.code).toBe(code)
  })

  it('400 without a token and 401 without a user', async () => {
    const { redeem, calls } = await setup()
    expect((await redeem({})).status).toBe(400)
    expect((await redeem({ token: 'abc' }, 'nobody')).status).toBe(401)
    expect(calls).toEqual([])
  })
})
