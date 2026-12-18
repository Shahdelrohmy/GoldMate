import type { SupabaseClient } from '@supabase/supabase-js'
import type { DashboardInvoice } from '../domain/dashboard.js'

// Dashboard reads (B8). The client uses the secret key, which BYPASSES RLS:
// every query MUST filter by tenant_id (the shop). No customer column (used_by) is ever selected.

export type DashboardRepo = {
  /** Every invoice of the shop, without any customer data. */
  invoices(tenantId: string): Promise<DashboardInvoice[]>
}

const COLUMNS = 'id, piece_type, karat, weight_g, price_piasters, product_id, created_at, expires_at, used_at'
const PAGE = 1000

function check(what: string, error: { message: string } | null): void {
  if (error) throw new Error(`${what}: ${error.message}`)
}

export function createDashboardRepo(client: SupabaseClient): DashboardRepo {
  return {
    async invoices(tenantId) {
      const all: DashboardInvoice[] = []
      for (let start = 0; ; start += PAGE) {
        const { data, error } = await client
          .from('shop_invoices')
          .select(COLUMNS)
          .eq('tenant_id', tenantId)
          .order('created_at', { ascending: false })
          .order('id')
          .range(start, start + PAGE - 1)
        check('list shop invoices', error)
        const rows = (data ?? []) as DashboardInvoice[]
        // numeric and bigint can arrive as text.
        all.push(...rows.map((r) => ({ ...r, weight_g: Number(r.weight_g), price_piasters: Number(r.price_piasters) })))
        if (rows.length < PAGE) return all
      }
    },
  }
}
