import type { SupabaseClient } from '@supabase/supabase-js'
import type { Karat } from '../domain/gold.js'
import { imageUrl } from './images.js'

// shop_products queries (F-21). The client uses the secret key, which BYPASSES RLS:
// every query MUST filter by tenant_id (the shop). There is no price column: the price is computed on read.

export type ProductFields = {
  name: string
  piece_type: 'coin' | 'bar' | 'jewelry'
  karat: Karat
  weight_g: number
  /** Path in the public bucket "shop-images" (<owner user id>/<file>), or null = no photo. */
  image_path: string | null
}
export type ProductRow = Omit<ProductFields, 'image_path'> & { id: string; image_path: string | null; image_url: string | null }

export type ProductsRepo = {
  /** Newest first. */
  list(tenantId: string): Promise<ProductRow[]>
  insert(tenantId: string, fields: ProductFields): Promise<ProductRow>
  /** Every product of these shops, newest first (the Marketplace). */
  listMany(tenantIds: string[]): Promise<(ProductRow & { tenant_id: string; created_at: string })[]>
  /** null = this shop has no product with this id. */
  update(tenantId: string, id: string, changes: Partial<ProductFields>): Promise<ProductRow | null>
  /** false = this shop has no product with this id. */
  remove(tenantId: string, id: string): Promise<boolean>
}

const COLUMNS = 'id, name, piece_type, karat, weight_g, image_path'
const PAGE = 1000

function check(what: string, error: { message: string } | null): void {
  if (error) throw new Error(`${what}: ${error.message}`)
}

export function createProductsRepo(client: SupabaseClient): ProductsRepo {
  const toProduct = (row: unknown): ProductRow => {
    const r = row as Omit<ProductRow, 'image_url'>
    return { ...r, weight_g: Number(r.weight_g), image_url: imageUrl(client, r.image_path) }
  }

  return {
    async listMany(tenantIds) {
      const all: (ProductRow & { tenant_id: string; created_at: string })[] = []
      if (tenantIds.length === 0) return all
      for (let start = 0; ; start += PAGE) {
        const { data, error } = await client
          .from('shop_products')
          .select(`${COLUMNS}, tenant_id, created_at`)
          .in('tenant_id', tenantIds)
          .order('created_at', { ascending: false })
          .order('id')
          .range(start, start + PAGE - 1)
        check('list marketplace products', error)
        const rows = (data ?? []) as unknown as { tenant_id: string; created_at: string }[]
        all.push(...rows.map((r) => ({ ...toProduct(r), tenant_id: r.tenant_id, created_at: r.created_at })))
        if (rows.length < PAGE) return all
      }
    },

    async list(tenantId) {
      const { data, error } = await client
        .from('shop_products')
        .select(COLUMNS)
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: false })
      check('list products', error)
      return (data ?? []).map(toProduct)
    },

    async insert(tenantId, fields) {
      const { data, error } = await client
        .from('shop_products')
        .insert({ ...fields, tenant_id: tenantId })
        .select(COLUMNS)
        .single()
      check('add product', error)
      return toProduct(data)
    },

    async update(tenantId, id, changes) {
      const { data, error } = await client
        .from('shop_products')
        .update(changes)
        .eq('tenant_id', tenantId)
        .eq('id', id)
        .select(COLUMNS)
        .maybeSingle()
      check('update product', error)
      return data ? toProduct(data) : null
    },

    async remove(tenantId, id) {
      const { data, error } = await client
        .from('shop_products')
        .delete()
        .eq('tenant_id', tenantId)
        .eq('id', id)
        .select('id')
      check('delete product', error)
      return (data ?? []).length > 0
    },
  }
}
