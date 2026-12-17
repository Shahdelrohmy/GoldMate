import type { SupabaseClient } from '@supabase/supabase-js'
import type { Karat } from '../domain/gold.js'

// shop_products queries (F-21). The client uses the secret key, which BYPASSES RLS:
// every query MUST filter by tenant_id (the shop). There is no price column: the price is computed on read.

export type ProductFields = {
  name: string
  piece_type: 'coin' | 'bar' | 'jewelry'
  karat: Karat
  weight_g: number
}
export type ProductRow = ProductFields & { id: string }

export type ProductsRepo = {
  /** Newest first. */
  list(tenantId: string): Promise<ProductRow[]>
  insert(tenantId: string, fields: ProductFields): Promise<ProductRow>
  /** null = this shop has no product with this id. */
  update(tenantId: string, id: string, changes: Partial<ProductFields>): Promise<ProductRow | null>
  /** false = this shop has no product with this id. */
  remove(tenantId: string, id: string): Promise<boolean>
}

const COLUMNS = 'id, name, piece_type, karat, weight_g'

function check(what: string, error: { message: string } | null): void {
  if (error) throw new Error(`${what}: ${error.message}`)
}

function toProduct(row: unknown): ProductRow {
  const r = row as ProductRow
  return { ...r, weight_g: Number(r.weight_g) }
}

export function createProductsRepo(client: SupabaseClient): ProductsRepo {
  return {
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
