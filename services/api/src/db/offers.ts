import type { SupabaseClient } from '@supabase/supabase-js'
import type { OfferWindow } from '../domain/offers.js'

// shop_offers queries. The client uses the secret key, which BYPASSES RLS:
// every query MUST filter by tenant_id (the shop).

export type OfferFields = OfferWindow & { title: string }
export type OfferRow = OfferFields & { id: string }

export type OffersRepo = {
  /** The shop's only offer (running or finished), or null. */
  find(tenantId: string): Promise<OfferRow | null>
  /** null = the shop already has an offer. */
  insert(tenantId: string, fields: OfferFields): Promise<OfferRow | null>
  /** false = this shop has no offer with this id. */
  remove(tenantId: string, id: string): Promise<boolean>
}

const COLUMNS = 'id, title, premium_type, premium_value, starts_at, ends_at'

/** Postgres: unique_violation. */
const UNIQUE_VIOLATION = '23505'

function check(what: string, error: { message: string } | null): void {
  if (error) throw new Error(`${what}: ${error.message}`)
}

function toOffer(row: unknown): OfferRow {
  const r = row as OfferRow
  return { ...r, premium_value: Number(r.premium_value) }
}

export function createOffersRepo(client: SupabaseClient): OffersRepo {
  return {
    async find(tenantId) {
      const { data, error } = await client.from('shop_offers').select(COLUMNS).eq('tenant_id', tenantId).maybeSingle()
      check('read shop offer', error)
      return data ? toOffer(data) : null
    },

    async insert(tenantId, fields) {
      const { data, error } = await client
        .from('shop_offers')
        .insert({ ...fields, tenant_id: tenantId })
        .select(COLUMNS)
        .single()
      if (error?.code === UNIQUE_VIOLATION) return null
      check('start shop offer', error)
      return toOffer(data)
    },

    async remove(tenantId, id) {
      const { data, error } = await client.from('shop_offers').delete().eq('tenant_id', tenantId).eq('id', id).select('id')
      check('end shop offer', error)
      return (data ?? []).length > 0
    },
  }
}
