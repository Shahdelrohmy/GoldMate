import { createClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { createVaultRepo } from '../src/db/vault.js'

// The secret key bypasses RLS, so this checks the real queries: every gold_records request is limited to the owner.
function recordingRepo() {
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
  return { repo: createVaultRepo(client), calls }
}

describe('createVaultRepo', () => {
  it('filters list, find, update and delete by owner_id', async () => {
    const { repo, calls } = recordingRepo()
    await repo.list('me')
    await repo.find('me', 'r1')
    await repo.update('me', 'r1', { weight_g: 2 })
    await repo.remove('me', 'r1')
    expect(calls.map((c) => c.method)).toEqual(['GET', 'GET', 'PATCH', 'DELETE'])
    for (const call of calls) expect(call.url.searchParams.get('owner_id')).toBe('eq.me')
  })

  it('insert sets the owner and source on the server', async () => {
    const { repo, calls } = recordingRepo()
    await repo
      .insert('me', { piece_type: 'bar', karat: 24, weight_g: 1, price_piasters: 1, making_charge_piasters: null, purchased_on: '2026-01-01', shop_name: null, invoice_image_path: null })
      .catch(() => {}) // the fake reply has no row; only the request matters here
    expect(JSON.parse(calls[0]?.body ?? '{}')).toMatchObject({ owner_id: 'me', source: 'manual' })
  })
})
