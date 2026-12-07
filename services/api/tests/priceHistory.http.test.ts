import request from 'supertest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createApp } from '../src/app.js'
import { withSettings } from './helpers/withSettings.js'
import type { AuthUser, TokenVerifier } from '../src/services/auth.js'

const users: Record<string, AuthUser> = {
  'token-individual': { id: 'u1', role: 'individual' },
}

const verifyToken: TokenVerifier = async (token) => users[token] ?? null
const AUTH = 'Bearer token-individual'

const HOUR_MS = 60 * 60 * 1000
const DAY_MS = 24 * HOUR_MS

type Row = { fetched_at: string; ounce_usd: number; usd_egp: number }

function row(at: number, ounceUsd = 3650): Row {
  return {
    fetched_at: new Date(at).toISOString(),
    ounce_usd: ounceUsd,
    usd_egp: 54.693,
  }
}

// Fake Supabase: gives the rows back page by page, like the real range() does.
function fakeSupabase(rows: Row[], error: { message: string } | null = null) {
  const seen = { since: '', ranges: [] as Array<[number, number]> }

  const builder = {
    select: vi.fn(),
    gte: vi.fn(),
    order: vi.fn(),
    range: vi.fn(),
  }

  builder.select.mockReturnValue(builder)
  builder.order.mockReturnValue(builder)
  builder.gte.mockImplementation((_column: string, value: string) => {
    seen.since = value
    return builder
  })
  builder.range.mockImplementation(async (from: number, to: number) => {
    seen.ranges.push([from, to])

    if (error) {
      return { data: null, error }
    }

    const matching = rows.filter((r) => r.fetched_at >= seen.since)
    return { data: matching.slice(from, to + 1), error: null }
  })

  const client = withSettings({ from: vi.fn(() => builder) } as unknown as SupabaseClient)

  return { client, seen }
}

function get(client: SupabaseClient, query: string, token = AUTH) {
  return request(createApp({ verifyToken, supabase: client }))
    .get(`/prices/history${query}`)
    .set('Authorization', token)
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('GET /prices/history: input', () => {
  it('401 without a token', async () => {
    const { client } = fakeSupabase([])
    const res = await request(createApp({ verifyToken, supabase: client }))
      .get('/prices/history?karat=24&range=1W')

    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('unauthorized')
  })

  it.each([
    ['missing karat', '?range=1W'],
    ['missing range', '?karat=24'],
    ['unknown karat', '?karat=22&range=1W'],
    ['unknown range', '?karat=24&range=5Y'],
    ['karat given twice', '?karat=24&karat=21&range=1W'],
  ])('400 validation_failed: %s', async (_name, query) => {
    const { client, seen } = fakeSupabase([])
    const res = await get(client, query)

    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('validation_failed')
    expect(seen.ranges).toHaveLength(0)
  })
})

describe('GET /prices/history: result', () => {
  it('1W returns every point with the gram price of the karat', async () => {
    const now = Date.now()
    const { client, seen } = fakeSupabase([
      row(now - 8 * DAY_MS), // older than a week: not returned
      row(now - 3 * HOUR_MS, 3650),
      row(now - 2 * HOUR_MS, 3650),
      row(now - 1 * HOUR_MS, 3700),
    ])

    const res = await get(client, '?karat=21&range=1W')

    expect(res.status).toBe(200)
    expect(res.body.karat).toBe(21)
    expect(res.body.points.map((p: { gram_price_piasters: number }) => p.gram_price_piasters))
      .toEqual([561595, 561595, 569288])
    expect(res.body.change_pct).toBe(1.37)

    const since = Date.parse(seen.since)
    expect(Math.abs(now - 7 * DAY_MS - since)).toBeLessThan(60 * 1000)
  })

  it('the price is the market price: no Spread is taken off', async () => {
    const { client } = fakeSupabase([row(Date.now() - HOUR_MS, 3650)])
    const res = await get(client, '?karat=24&range=1W')

    expect(res.body.points[0].gram_price_piasters).toBe(641823)
  })

  it('3M returns one point per day: the last one', async () => {
    const todayStart = Math.floor(Date.now() / DAY_MS) * DAY_MS
    const yesterday = todayStart - DAY_MS
    const twoDaysAgo = todayStart - 2 * DAY_MS

    const { client } = fakeSupabase([
      row(twoDaysAgo + 3 * HOUR_MS, 3650),
      row(yesterday + 1 * HOUR_MS, 3650),
      row(yesterday + 5 * HOUR_MS, 3650),
      row(yesterday + 20 * HOUR_MS, 3700),
    ])

    const res = await get(client, '?karat=24&range=3M')

    expect(res.status).toBe(200)
    expect(res.body.points).toEqual([
      { at: new Date(twoDaysAgo + 3 * HOUR_MS).toISOString(), gram_price_piasters: 641823 },
      { at: new Date(yesterday + 20 * HOUR_MS).toISOString(), gram_price_piasters: 650615 },
    ])
    expect(res.body.change_pct).toBe(1.37)
  })

  it('an empty history is a 200 with no points', async () => {
    const { client } = fakeSupabase([])
    const res = await get(client, '?karat=18&range=1M')

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ karat: 18, points: [], change_pct: null })
  })

  it('one point has no change_pct', async () => {
    const { client } = fakeSupabase([row(Date.now() - HOUR_MS)])
    const res = await get(client, '?karat=24&range=1W')

    expect(res.body.points).toHaveLength(1)
    expect(res.body.change_pct).toBeNull()
  })

  it('reads more than 1000 rows page by page', async () => {
    const start = Date.now() - 3000 * HOUR_MS
    const rows = Array.from({ length: 2500 }, (_, i) => row(start + i * HOUR_MS))
    const { client, seen } = fakeSupabase(rows)

    const res = await get(client, '?karat=24&range=1Y')

    expect(res.status).toBe(200)
    expect(seen.ranges).toEqual([
      [0, 999],
      [1000, 1999],
      [2000, 2999],
    ])
    // 2500 hourly points are about 105 days: one point per day, not 2500.
    expect(res.body.points.length).toBeLessThan(120)
    expect(res.body.points.length).toBeGreaterThan(100)
  })

  it('a database error is a 500 internal_error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { client } = fakeSupabase([], { message: 'Database unavailable' })

    const res = await get(client, '?karat=24&range=1W')

    expect(res.status).toBe(500)
    expect(res.body.error.code).toBe('internal_error')
  })
})