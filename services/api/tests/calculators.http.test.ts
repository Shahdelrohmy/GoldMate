import request from 'supertest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app.js'
import type { VaultRepo } from '../src/db/vault.js'
import type { AuthUser, TokenVerifier } from '../src/services/auth.js'

const users: Record<string, AuthUser> = {
  'token-individual': { id: 'u1', role: 'individual' },
}

const verifyToken: TokenVerifier = async (token) => users[token] ?? null
const AUTH = 'Bearer token-individual'

// 3650 USD per ounce x 54.693 EGP per USD = 641823 piasters per gram of 24K.
const PRICE = { ounceUsd: 3650, usdEgp: 54.693 }

const BUY_SELL = '/calculators/buy-sell'
const BREAK_EVEN = '/calculators/break-even'
const MAKING = '/calculators/making-charge'

// Settings answer by key: the Spread, and the local market premium (null = no premium).
function repoWith(price: typeof PRICE | null = PRICE, spread: unknown = 3000, premium: unknown = null) {
  const latestPrice = vi.fn(async () => price)
  const setting = vi.fn(async (key: string) => (key === 'local_market_premium_pct' ? premium : spread))
  const repo = { latestPrice, setting } as unknown as VaultRepo

  return { repo, latestPrice, setting }
}

function post(repo: VaultRepo, path: string, body: unknown, token: string | null = AUTH) {
  const req = request(createApp({ verifyToken, vaultRepo: repo })).post(path)

  if (token) {
    req.set('Authorization', token)
  }

  return req.send(body as object)
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('calculators: auth', () => {
  it.each([BUY_SELL, BREAK_EVEN, MAKING])('401 without a token: %s', async (path) => {
    const { repo } = repoWith()
    const res = await post(repo, path, { weight_g: 8, karat: 21 }, null)

    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('unauthorized')
  })
})

describe('calculators: input', () => {
  const pieces = [
    ['missing weight_g', { karat: 21 }],
    ['weight_g 0', { weight_g: 0, karat: 21 }],
    ['weight_g negative', { weight_g: -5, karat: 21 }],
    ['weight_g with 4 decimals', { weight_g: 1.2345, karat: 21 }],
    ['weight_g too large', { weight_g: 10_000_000, karat: 21 }],
    ['weight_g as text', { weight_g: '8', karat: 21 }],
    ['missing karat', { weight_g: 8 }],
    ['karat 22', { weight_g: 8, karat: 22 }],
    ['karat as text', { weight_g: 8, karat: '21' }],
  ] as const

  it.each(pieces)('buy-sell 400: %s', async (_name, body) => {
    const { repo, latestPrice } = repoWith()
    const res = await post(repo, BUY_SELL, body)

    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('validation_failed')
    expect(latestPrice).not.toHaveBeenCalled()
  })

  it('400 for an empty body, with no body at all', async () => {
    const { repo } = repoWith()

    expect((await post(repo, BUY_SELL, {})).status).toBe(400)
    expect((await post(repo, BREAK_EVEN, {})).status).toBe(400)
    expect((await post(repo, MAKING, {})).status).toBe(400)
  })

  it.each([
    ['negative making charge', { making_charge_piasters: -1 }],
    ['fractional making charge', { making_charge_piasters: 1.5 }],
    ['making charge as text', { making_charge_piasters: '100' }],
  ])('buy-sell 400: %s', async (_name, extra) => {
    const { repo } = repoWith()
    const res = await post(repo, BUY_SELL, { weight_g: 8, karat: 21, ...extra })

    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('validation_failed')
  })

  it('break-even 400 without a purchase price, or with a bad one', async () => {
    const { repo } = repoWith()

    expect((await post(repo, BREAK_EVEN, { weight_g: 8, karat: 21 })).status).toBe(400)
    expect((await post(repo, BREAK_EVEN, { weight_g: 8, karat: 21, purchase_price_piasters: -1 })).status).toBe(400)
    expect((await post(repo, BREAK_EVEN, { weight_g: 8, karat: 21, purchase_price_piasters: 10.5 })).status).toBe(400)
  })

  it('making-charge 400 without a total price, or with a bad one', async () => {
    const { repo } = repoWith()

    expect((await post(repo, MAKING, { weight_g: 8, karat: 21 })).status).toBe(400)
    expect((await post(repo, MAKING, { weight_g: 8, karat: 21, total_price_piasters: -1 })).status).toBe(400)
    expect((await post(repo, MAKING, { weight_g: 8, karat: 21, total_price_piasters: 1e30 })).status).toBe(400)
  })

  it('400, not 500, when the numbers are too large to calculate', async () => {
    const { repo } = repoWith()
    const res = await post(repo, BUY_SELL, {
      weight_g: 8,
      karat: 21,
      making_charge_piasters: Number.MAX_SAFE_INTEGER,
    })

    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('validation_failed')
  })
})

describe('calculators: no price', () => {
  it.each([
    [BUY_SELL, { weight_g: 8, karat: 21 }],
    [BREAK_EVEN, { weight_g: 8, karat: 21, purchase_price_piasters: 4542761 }],
    [MAKING, { weight_g: 8, karat: 21, total_price_piasters: 4542761 }],
  ])('404 price_unavailable: %s', async (path, body) => {
    const { repo } = repoWith(null)
    const res = await post(repo, path, body)

    expect(res.status).toBe(404)
    expect(res.body.error.code).toBe('price_unavailable')
  })
})

describe('POST /calculators/buy-sell', () => {
  it('200 with the numbers of the contract', async () => {
    const { repo } = repoWith()
    const res = await post(repo, BUY_SELL, { weight_g: 8, karat: 21, making_charge_piasters: 50000 })

    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      pure_weight_g: 7,
      gram_price_piasters: 561595,
      gold_value_piasters: 4492761,
      making_charge_piasters: 50000,
      buy_total_piasters: 4542761,
      sell_total_piasters: 4471761,
      spread_piasters_per_gram: 3000,
      is_estimate: true,
    })
  })

  it('the making charge is optional (missing or null means 0)', async () => {
    const { repo } = repoWith()
    const missing = await post(repo, BUY_SELL, { weight_g: 10, karat: 24 })
    const none = await post(repo, BUY_SELL, { weight_g: 10, karat: 24, making_charge_piasters: null })

    expect(missing.status).toBe(200)
    expect(missing.body.making_charge_piasters).toBe(0)
    expect(missing.body.buy_total_piasters).toBe(6418230)
    expect(none.body).toEqual(missing.body)
  })

  it('ignores fields it does not know', async () => {
    const { repo } = repoWith()
    const res = await post(repo, BUY_SELL, { weight_g: 10, karat: 24, owner_id: 'x', spread: 99999 })

    expect(res.status).toBe(200)
    expect(res.body.spread_piasters_per_gram).toBe(3000)
  })

  it('a Spread bigger than the price sells for 0', async () => {
    const { repo } = repoWith(PRICE, 700000)
    const res = await post(repo, BUY_SELL, { weight_g: 10, karat: 24 })

    expect(res.status).toBe(200)
    expect(res.body.sell_total_piasters).toBe(0)
  })

  it('reads the Spread from app_settings on every request', async () => {
    const { repo, setting } = repoWith()
    const spreads = [3000, 5000]
    setting.mockImplementation(async (key: string) => (key === 'local_market_premium_pct' ? null : spreads.shift()))

    const first = await post(repo, BUY_SELL, { weight_g: 10, karat: 24 })
    const second = await post(repo, BUY_SELL, { weight_g: 10, karat: 24 })

    expect(first.body.spread_piasters_per_gram).toBe(3000)
    expect(first.body.sell_total_piasters).toBe(6388230)
    expect(second.body.spread_piasters_per_gram).toBe(5000)
    expect(second.body.sell_total_piasters).toBe(6368230)
  })
})

describe('POST /calculators/break-even', () => {
  it('200 with the numbers of the contract', async () => {
    const { repo } = repoWith()
    const res = await post(repo, BREAK_EVEN, { weight_g: 8, karat: 21, purchase_price_piasters: 4542761 })

    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      pure_weight_g: 7,
      spread_piasters_per_gram: 3000,
      break_even_gram24_piasters: 651966,
      current_gram24_piasters: 641823,
      difference_piasters: 10143,
      is_estimate: true,
    })
  })
})

describe('POST /calculators/making-charge', () => {
  it('200 with the numbers of the contract', async () => {
    const { repo } = repoWith()
    const res = await post(repo, MAKING, { weight_g: 8, karat: 21, total_price_piasters: 4542761 })

    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      gold_value_piasters: 4492761,
      total_making_piasters: 50000,
      making_per_gram_piasters: 6250,
      is_estimate: true,
    })
  })

  it('a price below the gold value gives a making charge of 0, not a negative number', async () => {
    const { repo } = repoWith()
    const res = await post(repo, MAKING, { weight_g: 8, karat: 21, total_price_piasters: 4000000 })

    expect(res.status).toBe(200)
    expect(res.body.total_making_piasters).toBe(0)
    expect(res.body.making_per_gram_piasters).toBe(0)
  })

  it('does not need the Spread', async () => {
    const { repo, setting } = repoWith(PRICE, null)
    const res = await post(repo, MAKING, { weight_g: 8, karat: 21, total_price_piasters: 4542761 })

    expect(res.status).toBe(200)
    expect(setting).not.toHaveBeenCalledWith('default_spread_piasters_per_gram')
  })
})

describe('calculators: Spread is never guessed', () => {
  it.each([
    ['missing', null],
    ['text', '3000'],
    ['negative', -1],
    ['fractional', 1.5],
  ])('500 internal_error for buy-sell and break-even when the Spread is %s', async (_name, spread) => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { repo } = repoWith(PRICE, spread)

    const buy = await post(repo, BUY_SELL, { weight_g: 8, karat: 21 })
    const even = await post(repo, BREAK_EVEN, { weight_g: 8, karat: 21, purchase_price_piasters: 4542761 })

    expect(buy.status).toBe(500)
    expect(buy.body.error.code).toBe('internal_error')
    expect(even.status).toBe(500)
    expect(even.body.error.code).toBe('internal_error')
  })
})
