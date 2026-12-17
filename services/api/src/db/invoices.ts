import type { SupabaseClient } from '@supabase/supabase-js'

// shop_invoices queries (F-20). The client uses the secret key, which BYPASSES RLS:
// every query MUST filter by tenant_id (the shop).

export type InvoiceFields = {
  piece_type: 'coin' | 'bar' | 'jewelry'
  karat: 24 | 21 | 18
  weight_g: number
  price_piasters: number
  making_charge_piasters: number | null
  product_id: string | null
  token_hash: string
  expires_at: string
}

export type InvoicesRepo = {
  /** true only when the product exists AND belongs to this shop. */
  ownsProduct(tenantId: string, productId: string): Promise<boolean>
  insert(tenantId: string, fields: InvoiceFields): Promise<{ id: string }>
  /** Raw value of one app_settings row, or null when the row is missing. */
  setting(key: string): Promise<unknown>
}

function check(what: string, error: { message: string } | null): void {
  if (error) throw new Error(`${what}: ${error.message}`)
}

export function createInvoicesRepo(client: SupabaseClient): InvoicesRepo {
  return {
    async ownsProduct(tenantId, productId) {
      const { data, error } = await client
        .from('shop_products')
        .select('id')
        .eq('tenant_id', tenantId)
        .eq('id', productId)
        .maybeSingle()
      check('find shop product', error)
      return data !== null
    },

    async insert(tenantId, fields) {
      const { data, error } = await client
        .from('shop_invoices')
        .insert({ ...fields, tenant_id: tenantId })
        .select('id')
        .single()
      check('issue invoice', error)
      return { id: (data as { id: string }).id }
    },

    async setting(key) {
      const { data, error } = await client.from('app_settings').select('value').eq('key', key).maybeSingle()
      check('read app setting', error)
      return data ? (data.value as unknown) : null
    },
  }
}
