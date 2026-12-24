import type { SupabaseClient } from '@supabase/supabase-js'

// Admin moderation reads/writes: suspend a shop, list users, invoices and reviews, delete a review.
// The client uses the secret key, which BYPASSES RLS: only routes behind requireRole('admin') may call this.
// Never selected: invoice token_hash, license paths, user passwords.

export type AdminUserRow = { id: string; email: string | null; role: 'individual' | 'shop' | 'admin'; language: 'ar' | 'en'; created_at: string }

export type AdminInvoiceRow = {
  id: string
  shop: { id: string; name: string }
  piece_type: 'coin' | 'bar' | 'jewelry'
  karat: 24 | 21 | 18
  weight_g: number
  price_piasters: number
  created_at: string
  expires_at: string
  used_at: string | null
}

export type AdminReviewRow = {
  id: string
  shop: { id: string; name: string }
  rating: number
  comment: string | null
  reply: string | null
  created_at: string
}

export type AdminModerationRepo = {
  /** approved -> suspended. false = the shop was not approved. */
  suspendShop(id: string, reason: string): Promise<boolean>
  /** suspended -> approved. false = the shop was not suspended. */
  reinstateShop(id: string): Promise<boolean>
  /** Newest first. */
  listUsers(limit: number): Promise<AdminUserRow[]>
  listInvoices(limit: number): Promise<AdminInvoiceRow[]>
  listReviews(limit: number): Promise<AdminReviewRow[]>
  /** false = there was nothing to delete. */
  deleteReview(id: string): Promise<boolean>
}

function check(what: string, error: { message: string } | null): void {
  if (error) throw new Error(`${what}: ${error.message}`)
}

type ShopRef = { id: string; name: string } | { id: string; name: string }[] | null
const oneShop = (ref: ShopRef): { id: string; name: string } => {
  const shop = Array.isArray(ref) ? ref[0] : ref
  return shop ?? { id: '', name: '' }
}

export function createAdminModerationRepo(client: SupabaseClient): AdminModerationRepo {
  return {
    async suspendShop(id, reason) {
      const { data, error } = await client
        .from('shops')
        .update({ status: 'suspended', rejection_reason: reason })
        .eq('id', id)
        .eq('status', 'approved')
        .select('id')
      check('suspend shop', error)
      return (data ?? []).length > 0
    },

    async reinstateShop(id) {
      const { data, error } = await client
        .from('shops')
        .update({ status: 'approved', rejection_reason: null })
        .eq('id', id)
        .eq('status', 'suspended')
        .select('id')
      check('reinstate shop', error)
      return (data ?? []).length > 0
    },

    async listUsers(limit) {
      const { data, error } = await client
        .from('profiles')
        .select('id, role, language, created_at')
        .order('created_at', { ascending: false })
        .limit(limit)
      check('list users', error)
      const profiles = (data ?? []) as Omit<AdminUserRow, 'email'>[]
      // Emails live in the auth schema: read them page by page (a graduation-size project has a few hundred users).
      const emails = new Map<string, string>()
      for (let page = 1; page <= 10; page++) {
        const listed = await client.auth.admin.listUsers({ page, perPage: 1000 })
        check('list user emails', listed.error)
        for (const user of listed.data.users) if (user.email) emails.set(user.id, user.email)
        if (listed.data.users.length < 1000) break
      }
      return profiles.map((p) => ({ ...p, email: emails.get(p.id) ?? null }))
    },

    async listInvoices(limit) {
      const { data, error } = await client
        .from('shop_invoices')
        .select('id, piece_type, karat, weight_g, price_piasters, created_at, expires_at, used_at, shops(id, name)')
        .order('created_at', { ascending: false })
        .limit(limit)
      check('list invoices', error)
      return ((data ?? []) as unknown as (Omit<AdminInvoiceRow, 'shop'> & { shops: ShopRef })[]).map(({ shops, ...row }) => ({
        ...row,
        weight_g: Number(row.weight_g),
        price_piasters: Number(row.price_piasters),
        shop: oneShop(shops),
      }))
    },

    async listReviews(limit) {
      const { data, error } = await client
        .from('shop_reviews')
        .select('id, rating, comment, reply, created_at, shops(id, name)')
        .order('created_at', { ascending: false })
        .limit(limit)
      check('list reviews', error)
      return ((data ?? []) as unknown as (Omit<AdminReviewRow, 'shop'> & { shops: ShopRef })[]).map(({ shops, ...row }) => ({
        ...row,
        shop: oneShop(shops),
      }))
    },

    async deleteReview(id) {
      const { data, error } = await client.from('shop_reviews').delete().eq('id', id).select('id')
      check('delete review', error)
      return (data ?? []).length > 0
    },
  }
}
