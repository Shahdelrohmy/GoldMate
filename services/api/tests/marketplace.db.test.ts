import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { createMarketplaceRepo } from '../src/db/marketplace.js'
import { createReviewsRepo } from '../src/db/reviews.js'

// F-24: the client uses the secret key (no RLS), so the queries themselves must protect the data.

function fakeClient(rows: unknown[]) {
  const calls: unknown[][] = []
  const builder: Record<string, unknown> = {
    then: (resolve: (value: unknown) => unknown) => resolve({ data: rows, error: null }),
  }
  for (const method of ['select', 'eq', 'in', 'order', 'range', 'limit', 'maybeSingle']) {
    builder[method] = (...args: unknown[]) => {
      calls.push([method, ...args])
      return builder
    }
  }
  const client = {
    from: (table: string) => {
      calls.push(['from', table])
      return builder
    },
  } as unknown as SupabaseClient
  return { client, calls }
}

describe('createMarketplaceRepo queries', () => {
  it('approvedShops reads approved shops and public columns only', async () => {
    const { client, calls } = fakeClient([])
    await createMarketplaceRepo(client).approvedShops()

    expect(calls).toEqual([
      ['from', 'shops'],
      ['select', 'id, name, address, phone, latitude, longitude, premium_type, premium_value'],
      ['eq', 'status', 'approved'],
      ['limit', 1000],
    ])
  })
})

describe('createMarketplaceRepo ratings query', () => {
  it('reads stars of the asked shops only: no user ids and no comments', async () => {
    const { client, calls } = fakeClient([{ id: 'r1', tenant_id: 'shop-a', rating: 4 }])
    const stars = await createMarketplaceRepo(client).ratings(['shop-a'])

    expect(stars).toEqual(new Map([['shop-a', [4]]]))
    expect(calls).toEqual([
      ['from', 'shop_reviews'],
      ['select', 'id, tenant_id, rating'],
      ['in', 'tenant_id', ['shop-a']],
      ['order', 'id'],
      ['range', 0, 999],
    ])
  })
})

describe('createReviewsRepo shop lookup', () => {
  it('findApprovedShop asks for this shop only and only when approved', async () => {
    const { client, calls } = fakeClient([])
    await createReviewsRepo(client).findApprovedShop('shop-a')

    expect(calls).toEqual([
      ['from', 'shops'],
      ['select', 'id, owner_id'],
      ['eq', 'id', 'shop-a'],
      ['eq', 'status', 'approved'],
      ['maybeSingle'],
    ])
  })
})
