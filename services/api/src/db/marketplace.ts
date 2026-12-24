import type { SupabaseClient } from '@supabase/supabase-js'
import type { Premium } from '../domain/offers.js'
import { imageUrl } from './images.js'
import type { OfferRow } from './offers.js'
import type { ProductRow } from './products.js'

// Marketplace reads (F-24). The client uses the secret key, which BYPASSES RLS: only APPROVED shops and only
// public columns are read. Never add license_path, owner_id or rejection_reason to these selects.

export type PublicShopRow = {
  id: string
  name: string
  address: string
  phone: string
  latitude: number | null
  longitude: number | null
  premium_type: Premium['type'] | null
  premium_value: number | null
}

export type MarketplaceRepo = {
  approvedShops(): Promise<PublicShopRow[]>
  /** The offers of these shops (several per shop), keyed by shop id. */
  offers(shopIds: string[]): Promise<Map<string, OfferRow[]>>
  /** How many times each product was bought (redeemed invoices), keyed by product id. */
  salesCounts(shopIds: string[]): Promise<Map<string, number>>
  /** The product with its shop id, whatever the shop status is: the service checks it. */
  findProduct(id: string): Promise<(ProductRow & { tenant_id: string }) | null>
  /** Review stars of these shops, keyed by shop id. Stars only: no user ids and no comments. */
  ratings(shopIds: string[]): Promise<Map<string, number[]>>
  readSetting(key: string): Promise<unknown>
}

const SHOP_COLUMNS = 'id, name, address, phone, latitude, longitude, premium_type, premium_value'
// Supabase returns at most 1000 rows per request: far above the number of shops of this project.
const MAX_SHOPS = 1000
const RATINGS_PAGE = 1000

function check(what: string, error: { message: string } | null): void {
  if (error) throw new Error(`${what}: ${error.message}`)
}

const numberOrNull = (value: unknown): number | null => (value === null ? null : Number(value))

export function createMarketplaceRepo(client: SupabaseClient): MarketplaceRepo {
  return {
    async approvedShops() {
      const { data, error } = await client.from('shops').select(SHOP_COLUMNS).eq('status', 'approved').limit(MAX_SHOPS)
      check('list marketplace shops', error)
      return ((data ?? []) as PublicShopRow[]).map((r) => ({
        ...r,
        latitude: numberOrNull(r.latitude),
        longitude: numberOrNull(r.longitude),
        premium_value: numberOrNull(r.premium_value),
      }))
    },

    async offers(shopIds) {
      if (shopIds.length === 0) return new Map()
      const { data, error } = await client
        .from('shop_offers')
        .select('id, tenant_id, title, premium_type, premium_value, starts_at, ends_at, image_path')
        .in('tenant_id', shopIds)
        .order('starts_at', { ascending: false })
      check('list marketplace offers', error)
      const result = new Map<string, OfferRow[]>()
      for (const { tenant_id, ...offer } of (data ?? []) as (Omit<OfferRow, 'image_url'> & { tenant_id: string })[]) {
        const list = result.get(tenant_id) ?? []
        list.push({ ...offer, premium_value: Number(offer.premium_value), image_url: imageUrl(client, offer.image_path) })
        result.set(tenant_id, list)
      }
      return result
    },

    async salesCounts(shopIds) {
      const result = new Map<string, number>()
      if (shopIds.length === 0) return result
      for (let start = 0; ; start += RATINGS_PAGE) {
        const { data, error } = await client
          .from('shop_invoices')
          .select('id, product_id')
          .in('tenant_id', shopIds)
          .not('used_at', 'is', null)
          .not('product_id', 'is', null)
          .order('id')
          .range(start, start + RATINGS_PAGE - 1)
        check('count marketplace sales', error)
        const rows = (data ?? []) as { product_id: string }[]
        for (const row of rows) result.set(row.product_id, (result.get(row.product_id) ?? 0) + 1)
        if (rows.length < RATINGS_PAGE) return result
      }
    },

    /** Read page by page: Supabase returns at most 1000 rows per request. */
    async ratings(shopIds) {
      const result = new Map<string, number[]>()
      if (shopIds.length === 0) return result
      for (let start = 0; ; start += RATINGS_PAGE) {
        const { data, error } = await client
          .from('shop_reviews')
          .select('id, tenant_id, rating')
          .in('tenant_id', shopIds)
          .order('id')
          .range(start, start + RATINGS_PAGE - 1)
        check('list marketplace ratings', error)
        const rows = (data ?? []) as { tenant_id: string; rating: number }[]
        for (const row of rows) {
          const stars = result.get(row.tenant_id) ?? []
          stars.push(Number(row.rating))
          result.set(row.tenant_id, stars)
        }
        if (rows.length < RATINGS_PAGE) return result
      }
    },

    async findProduct(id) {
      const { data, error } = await client
        .from('shop_products')
        .select('id, tenant_id, name, piece_type, karat, weight_g, image_path')
        .eq('id', id)
        .maybeSingle()
      check('read marketplace product', error)
      if (!data) return null
      const row = data as Omit<ProductRow, 'image_url'> & { tenant_id: string }
      return { ...row, weight_g: Number(row.weight_g), image_url: imageUrl(client, row.image_path) }
    },

    async readSetting(key) {
      const { data, error } = await client.from('app_settings').select('value').eq('key', key).maybeSingle()
      check('read app setting', error)
      return data?.value ?? null
    },
  }
}
