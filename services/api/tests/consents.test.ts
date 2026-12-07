import { createClient } from '@supabase/supabase-js'
import request from 'supertest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createApp } from '../src/app.js'
import { createConsentsRepo, type ConsentRow } from '../src/db/consents.js'
import { currentConsents } from '../src/services/consents.js'
import { fakeConsentsRepo } from './helpers/fakeConsentsRepo.js'
import { verifyToken } from './helpers/fakeVaultRepo.js'

function setup(options: Parameters<typeof fakeConsentsRepo>[0] = {}) {
  const fake = fakeConsentsRepo(options)
  const app = createApp({ verifyToken, consentsRepo: fake.repo })
  const as = (token: 'a' | 'b') => ({
    get: (url: string) => request(app).get(url).set('Authorization', `Bearer ${token}`),
    post: (url: string) => request(app).post(url).set('Authorization', `Bearer ${token}`),
  })
  return { ...fake, app, as }
}

const NONE = { granted: false, policy_version: null, created_at: null }

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

function row(type: ConsentRow['consent_type'], granted: boolean, at: string): ConsentRow {
  return { consent_type: type, granted, policy_version: 'DEMO-1', created_at: at }
}

describe('currentConsents', () => {
  it('no rows: both consents are not granted', () => {
    expect(currentConsents([])).toEqual([
      { consent_type: 'privacy', ...NONE },
      { consent_type: 'activity_tracking', ...NONE },
    ])
  })

  it('the newest row of each type wins, and the types are independent', () => {
    const result = currentConsents([
      row('privacy', true, '2026-12-06T10:00:00.000Z'),
      row('privacy', false, '2026-12-06T11:00:00.000Z'),
      row('activity_tracking', true, '2026-12-06T09:00:00.000Z'),
    ])

    expect(result.map((c) => [c.consent_type, c.granted])).toEqual([
      ['privacy', false],
      ['activity_tracking', true],
    ])
  })

  it('on the same time, the later row of the list wins', () => {
    const at = '2026-12-06T10:00:00.000Z'

    expect(currentConsents([row('privacy', true, at), row('privacy', false, at)])[0]?.granted).toBe(false)
  })
})

describe('/me/consents', () => {
  it.each([['get'], ['post']] as const)('401 without a token: %s', async (method) => {
    const { app } = setup()
    const res = await request(app)[method]('/me/consents').send({ consent_type: 'privacy', granted: true })

    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('unauthorized')
  })

  it('a user with no consents gets both types as not granted', async () => {
    const { as } = setup()
    const res = await as('a').get('/me/consents')

    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      consents: [
        { consent_type: 'privacy', ...NONE },
        { consent_type: 'activity_tracking', ...NONE },
      ],
    })
  })

  it('granting a consent answers 201 with its new state and the current policy version', async () => {
    const { as } = setup()
    const res = await as('a').post('/me/consents').send({ consent_type: 'privacy', granted: true })

    expect(res.status).toBe(201)
    expect(res.body).toEqual({
      consent_type: 'privacy',
      granted: true,
      policy_version: 'DEMO-1',
      created_at: '2026-12-06T10:00:01.000Z',
    })
  })

  it('one call changes one type only', async () => {
    const { as } = setup()
    await as('a').post('/me/consents').send({ consent_type: 'privacy', granted: true })

    const res = await as('a').get('/me/consents')

    expect(res.body.consents.map((c: { consent_type: string; granted: boolean }) => [c.consent_type, c.granted])).toEqual([
      ['privacy', true],
      ['activity_tracking', false],
    ])
  })

  it('withdrawing appends a new row: the old row is kept', async () => {
    const { as, rows } = setup()
    await as('a').post('/me/consents').send({ consent_type: 'activity_tracking', granted: true })
    await as('a').post('/me/consents').send({ consent_type: 'activity_tracking', granted: false })

    const res = await as('a').get('/me/consents')

    expect(rows.map((r) => r.granted)).toEqual([true, false])
    expect(res.body.consents[1]).toMatchObject({ consent_type: 'activity_tracking', granted: false, policy_version: 'DEMO-1' })
  })

  it('the policy version comes from app_settings, never from the app', async () => {
    const { as, rows } = setup({ policyVersion: 'v2' })
    await as('a').post('/me/consents').send({ consent_type: 'privacy', granted: true, policy_version: 'hacked' })

    expect(rows[0]?.policy_version).toBe('v2')
  })

  it.each([
    ['empty body', {}],
    ['missing granted', { consent_type: 'privacy' }],
    ['missing consent_type', { granted: true }],
    ['unknown consent_type', { consent_type: 'marketing', granted: true }],
    ['granted as text', { consent_type: 'privacy', granted: 'true' }],
  ])('400 validation_failed, nothing stored: %s', async (_name, body) => {
    const { as, rows } = setup()
    const res = await as('a').post('/me/consents').send(body)

    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('validation_failed')
    expect(rows).toEqual([])
  })

  it.each([
    ['missing', null],
    ['empty text', ''],
    ['not text', 2],
  ])('500 internal_error and nothing stored when the policy version is %s (never guessed)', async (_name, policyVersion) => {
    const { as, rows } = setup({ policyVersion })
    const res = await as('a').post('/me/consents').send({ consent_type: 'privacy', granted: true })

    expect(res.status).toBe(500)
    expect(res.body.error.code).toBe('internal_error')
    expect(rows).toEqual([])
  })

  it("a user never sees another user's consents", async () => {
    const { as } = setup()
    await as('a').post('/me/consents').send({ consent_type: 'privacy', granted: true })

    const res = await as('b').get('/me/consents')

    expect(res.body.consents[0]).toMatchObject({ consent_type: 'privacy', granted: false })
  })
})

describe('createConsentsRepo', () => {
  it('filters list and insert by user_id', async () => {
    const calls: { method: string; url: URL; body: string }[] = []
    const client = createClient('http://supabase.test', 'fake-key', {
      auth: { persistSession: false },
      global: {
        fetch: async (input, init) => {
          calls.push({ method: init?.method ?? 'GET', url: new URL(String(input)), body: String(init?.body ?? '') })
          return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } })
        },
      },
    })
    const repo = createConsentsRepo(client)

    await repo.list('me')
    await repo.add('me', { consent_type: 'privacy', granted: true, policy_version: 'v1' }).catch(() => {}) // the fake reply has no row

    expect(calls[0]?.url.searchParams.get('user_id')).toBe('eq.me')
    expect(JSON.parse(calls[1]?.body ?? '{}')).toMatchObject({ user_id: 'me', consent_type: 'privacy' })
  })
})