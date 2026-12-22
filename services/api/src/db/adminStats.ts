import type { SupabaseClient } from '@supabase/supabase-js'
import type { DashboardInvoice } from '../domain/dashboard.js'

// Platform-wide reads for the Admin dashboard. The client uses the secret key, which BYPASSES RLS and sees every shop:
// only the route behind requireRole('admin') may call this. Only counts and invoice money columns are read: no names, emails,
// invoice tokens or customer ids (used_by is never selected).

export type StatsCounts = {
  users: { individuals: number; shops: number; admins: number; new_last_7_days: number }
  shops: { pending: number; approved: number; rejected: number; suspended: number }
  products: number
  vault_records: number
  reviews: number
}

export type AdminStatsRepo = {
  counts(sinceIso: string): Promise<StatsCounts>
  /** Every invoice of every shop, money and time columns only. */
  invoices(): Promise<DashboardInvoice[]>
}

const COLUMNS = 'id, piece_type, karat, weight_g, price_piasters, product_id, created_at, expires_at, used_at'
const PAGE = 1000

function check(what: string, error: { message: string } | null): void {
  if (error) throw new Error(`${what}: ${error.message}`)
}

export function createAdminStatsRepo(client: SupabaseClient): AdminStatsRepo {
  async function count(table: string, filter?: (q: any) => any): Promise<number> {
    let query = client.from(table).select('id', { count: 'exact', head: true })
    if (filter) query = filter(query)
    const { count: n, error } = await query
    check(`count ${table}`, error)
    return n ?? 0
  }

  return {
    async counts(sinceIso) {
      const role = (r: string) => count('profiles', (q) => q.eq('role', r))
      const status = (s: string) => count('shops', (q) => q.eq('status', s))
      const [individuals, shops, admins, recent, pending, approved, rejected, suspended, products, vault, reviews] = await Promise.all([
        role('individual'), role('shop'), role('admin'),
        count('profiles', (q) => q.gte('created_at', sinceIso)),
        status('pending'), status('approved'), status('rejected'), status('suspended'),
        count('shop_products'), count('gold_records'), count('shop_reviews'),
      ])
      return {
        users: { individuals, shops, admins, new_last_7_days: recent },
        shops: { pending, approved, rejected, suspended },
        products,
        vault_records: vault,
        reviews,
      }
    },

    async invoices() {
      const all: DashboardInvoice[] = []
      for (let start = 0; ; start += PAGE) {
        const { data, error } = await client
          .from('shop_invoices')
          .select(COLUMNS)
          .order('created_at', { ascending: false })
          .order('id')
          .range(start, start + PAGE - 1)
        check('list invoices', error)
        const rows = (data ?? []) as DashboardInvoice[]
        all.push(...rows.map((r) => ({ ...r, weight_g: Number(r.weight_g), price_piasters: Number(r.price_piasters) })))
        if (rows.length < PAGE) return all
      }
    },
  }
}
