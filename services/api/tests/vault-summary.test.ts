import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { fakeVaultRepo, verifyToken } from './helpers/fakeVaultRepo.js'

// The Week 2 "Done" check: add 3 pieces, get the 8 numbers. Same worked example as docs/F-13-manual-check.md.
// ounce 3110.35 USD x 60 EGP / 31.1035 = 6,000 EGP per gram of 24K. Spread = 30 EGP per gram.
const price = { ounceUsd: 3110.35, usdEgp: 60 }
const pieces = [
  { piece_type: 'coin', karat: 21, weight_g: 8, price_piasters: 4_500_000, purchased_on: '2026-11-01' },
  { piece_type: 'bar', karat: 24, weight_g: 10, price_piasters: 6_200_000, purchased_on: '2026-11-02' },
  { piece_type: 'jewelry', karat: 18, weight_g: 12, price_piasters: 6_000_000, purchased_on: '2026-11-03' },
]
const summaryOf = (app: ReturnType<typeof createApp>, token = 'a') =>
  request(app).get('/vault/summary').set('Authorization', `Bearer ${token}`)

describe('GET /vault/summary', () => {
  it('needs a token', async () => {
    const app = createApp({ verifyToken, vaultRepo: fakeVaultRepo({ price, spread: 3000 }) })
    expect((await request(app).get('/vault/summary')).status).toBe(401)
  })

  it('3 pieces give the 8 numbers calculated by hand', async () => {
    const app = createApp({ verifyToken, vaultRepo: fakeVaultRepo({ price, spread: 3000 }) })
    for (const piece of pieces) {
      await request(app).post('/vault/records').set('Authorization', 'Bearer a').send(piece).expect(201)
    }
    const res = await summaryOf(app)
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      total_weight_g: 30,
      pure_weight_g: 26,
      total_invested_piasters: 16_700_000,
      average_cost_per_gram_piasters: 642_308,
      current_value_piasters: 15_600_000,
      selling_value_piasters: 15_522_000,
      profit_loss_piasters: -1_178_000,
      break_even_price_per_gram_piasters: 645_308,
      return_pct: -7.05,
      is_estimate: true,
    })
    // Another user's summary does not include these pieces.
    expect((await summaryOf(app, 'b')).body.total_weight_g).toBe(0)
  })

  it('empty vault: zeros and nulls, not an error', async () => {
    const res = await summaryOf(createApp({ verifyToken, vaultRepo: fakeVaultRepo({ price, spread: 3000 }) }))
    expect(res.status).toBe(200)
    expect(res.body).toMatchObject({ total_invested_piasters: 0, average_cost_per_gram_piasters: null, return_pct: null })
  })

  it('404 price_unavailable without a price', async () => {
    const res = await summaryOf(createApp({ verifyToken, vaultRepo: fakeVaultRepo({ spread: 3000 }) }))
    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('price_unavailable')
  })

  it.each([[null], ['3000'], [-1], [1.5]])('500 when the Spread setting is %j (never guessed)', async (spread) => {
    const res = await summaryOf(createApp({ verifyToken, vaultRepo: fakeVaultRepo({ price, spread }) }))
    expect(res.status).toBe(500)
    expect(res.body.error.code).toBe('internal_error')
  })
})
