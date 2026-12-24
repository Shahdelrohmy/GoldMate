import type { SupabaseClient } from '@supabase/supabase-js'
import type { OfferWindow } from '../domain/offers.js'
import { imageUrl } from './images.js'

// shop_offers queries. The client uses the secret key, which BYPASSES RLS:
// every query MUST filter by tenant_id (the shop). A shop may have several offers.

export type OfferFields = OfferWindow & { title: string; image_path: string | null }
export type OfferRow = OfferWindow & { id: string; title: string; image_path: string | null; image_url: string | null }

export type OffersRepo = {
  /** All offers of the shop (running, finished, or not lower any more), newest first. */
  list(tenantId: string): Promise<OfferRow[]>
  insert(tenantId: string, fields: OfferFields): Promise<OfferRow>
  /** false = this shop has no offer with this id. */
  remove(tenantId: string, id: string): Promise<boolean>
}

const COLUMNS = 'id, title, premium_type, premium_value, starts_at, ends_at, image_path'

function check(what: string, error: { message: string } | null): void {
  if (error) throw new Error(`${what}: ${error.message}`)
}

export function createOffersRepo(client: SupabaseClient): OffersRepo {
  const toOffer = (row: unknown): OfferRow => {
    const r = row as Omit<OfferRow, 'image_url'>
    return { ...r, premium_value: Number(r.premium_value), image_url: imageUrl(client, r.image_path) }
  }

  return {
    async list(tenantId) {
      const { data, error } = await client
        .from('shop_offers')
        .select(COLUMNS)
        .eq('tenant_id', tenantId)
        .order('starts_at', { ascending: false })
      check('list shop offers', error)
      return (data ?? []).map(toOffer)
    },

    async insert(tenantId, fields) {
      const { data, error } = await client
        .from('shop_offers')
        .insert({ ...fields, tenant_id: tenantId })
        .select(COLUMNS)
        .single()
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
