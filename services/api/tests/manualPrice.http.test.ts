import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createApp } from '../src/app.js'
import { withSettings } from './helpers/withSettings.js'
import type { AuthUser, TokenVerifier } from '../src/services/auth.js'

const users: Record<string, AuthUser> = {
  'token-individual': { id: 'u1', role: 'individual' },
  'token-admin': { id: 'u2', role: 'admin' },
}

const verifyToken: TokenVerifier = async (token) => users[token] ?? null
const URL = '/admin/prices/manual'
const ADMIN = 'Bearer token-admin'
const BODY = { ounce_usd: 3650, usd_egp: 54.693 }

// Fake Supabase: remembers the inserted row and answers "latest" with it.
function fakeSupabase(insertError: { message: string } | null = null) {
  const inserted: Array<Record<string, unknown>> = []
  let latest: Record<string, unknown> | null = null

  const builder = {
    insert: vi.fn(async (row: Record<string, unknown>) => {
      if (insertError) return { error: insertError }
      inserted.push(row)
      latest = { fetched_at: '2026-12-04T10:00:00.000Z', ...row }
      return { error: null }
    }),
    select: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
    maybeSingle: vi.fn(async () => ({ data: latest, error: null })),
  }

  builder.select.mockReturnValue(builder)
  builder.order.mockReturnValue(builder)
  builder.limit.mockReturnValue(builder)

  const client = withSettings({ from: vi.fn(() => builder) } as unknown as SupabaseClient)

  return { client, inserted }
}

function post(client: SupabaseClient, body: unknown, token: string | null = ADMIN) {
  const req = request(createApp({ verifyToken, supabase: client })).post(URL)

  if (token) {
    req.set('Authorization', token)
  }

  return req.send(body as object)
}

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('POST /admin/prices/manual', () => {
  it('401 without a token', async () => {
    const { client, inserted } = fakeSupabase()
    const res = await post(client, BODY, null)

    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('unauthorized')
    expect(inserted).toEqual([])
  })

  it('403 for a user who is not an admin, even with a valid body', async () => {
    const { client, inserted } = fakeSupabase()
    const res = await post(client, BODY, 'Bearer token-individual')

    expect(res.status).toBe(403)
    expect(res.body.error.code).toBe('forbidden')
    expect(inserted).toEqual([])
  })

  it.each([
    ['empty body', {}],
    ['missing usd_egp', { ounce_usd: 3650 }],
    ['ounce_usd 0', { ounce_usd: 0, usd_egp: 54.693 }],
    ['usd_egp negative', { ounce_usd: 3650, usd_egp: -1 }],
    ['ounce_usd as text', { ounce_usd: '3650', usd_egp: 54.693 }],
    ['ounce_usd too large', { ounce_usd: 1e9, usd_egp: 54.693 }],
  ])('400 validation_failed, nothing saved: %s', async (_name, body) => {
    const { client, inserted } = fakeSupabase()
    const res = await post(client, body)

    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('validation_failed')
    expect(inserted).toEqual([])
  })

  it('201: saves a row with source manual and answers like /prices/latest', async () => {
    const { client, inserted } = fakeSupabase()
    const res = await post(client, BODY)

    expect(res.status).toBe(201)
    expect(inserted).toEqual([{ ounce_usd: 3650, usd_egp: 54.693, source: 'manual' }])
    expect(res.body).toEqual({
      fetched_at: '2026-12-04T10:00:00.000Z',
      ounce_usd: 3650,
      usd_egp: 54.693,
      gram_price_piasters: { '24': 641823, '21': 561595, '18': 481367 },
      source: 'manual',
      is_estimate: true,
    })
  })

  it('a database error is a 500 internal_error', async () => {
    const { client } = fakeSupabase({ message: 'Database unavailable' })
    const res = await post(client, BODY)

    expect(res.status).toBe(500)
    expect(res.body.error.code).toBe('internal_error')
  })
})