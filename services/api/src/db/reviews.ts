import type { SupabaseClient } from '@supabase/supabase-js'

// shop_reviews queries (F-23). The client uses the secret key, which BYPASSES RLS:
// every query MUST filter by tenant_id (the shop). user_id is read here but the service never sends it out.

export type ReviewRow = {
  id: string
  user_id: string
  rating: number
  comment: string | null
  reply: string | null
  replied_at: string | null
  created_at: string
}

export type ReviewFields = { rating: number; comment: string | null }

/** An approved shop, with its owner so the service can refuse a review from the owner. */
export type ReviewableShop = { id: string; owner_id: string }

export type ReviewsRepo = {
  /** null = no such shop, or it is not approved. */
  findApprovedShop(shopId: string): Promise<ReviewableShop | null>
  /** All reviews of the shop, newest first. */
  list(tenantId: string): Promise<ReviewRow[]>
  findByUser(tenantId: string, userId: string): Promise<ReviewRow | null>
  /** Verified purchase: this user redeemed a QR invoice of this shop. */
  hasRedeemedInvoice(tenantId: string, userId: string): Promise<boolean>
  /** Writes or edits the review of this user. Only rating and comment change: the shop reply stays. */
  upsert(tenantId: string, userId: string, fields: ReviewFields): Promise<ReviewRow>
  /** null = this shop has no review with this id. */
  setReply(tenantId: string, reviewId: string, reply: string): Promise<ReviewRow | null>
  readSetting(key: string): Promise<unknown>
}

const COLUMNS = 'id, user_id, rating, comment, reply, replied_at, created_at'
// Supabase returns at most 1000 rows per request: far above the reviews of one shop in this project.
const MAX_REVIEWS = 1000

function check(what: string, error: { message: string } | null): void {
  if (error) throw new Error(`${what}: ${error.message}`)
}

export function createReviewsRepo(client: SupabaseClient): ReviewsRepo {
  return {
    async findApprovedShop(shopId) {
      const { data, error } = await client
        .from('shops')
        .select('id, owner_id')
        .eq('id', shopId)
        .eq('status', 'approved')
        .maybeSingle()
      check('read reviewed shop', error)
      return (data as ReviewableShop | null) ?? null
    },

    async list(tenantId) {
      const { data, error } = await client
        .from('shop_reviews')
        .select(COLUMNS)
        .eq('tenant_id', tenantId)
        .order('created_at', { ascending: false })
        .order('id', { ascending: false })
        .limit(MAX_REVIEWS)
      check('list shop reviews', error)
      return (data ?? []) as ReviewRow[]
    },

    async findByUser(tenantId, userId) {
      const { data, error } = await client
        .from('shop_reviews')
        .select(COLUMNS)
        .eq('tenant_id', tenantId)
        .eq('user_id', userId)
        .maybeSingle()
      check('read my review', error)
      return (data as ReviewRow | null) ?? null
    },

    async hasRedeemedInvoice(tenantId, userId) {
      const { data, error } = await client
        .from('shop_invoices')
        .select('id')
        .eq('tenant_id', tenantId)
        .eq('used_by', userId)
        .not('used_at', 'is', null)
        .limit(1)
      check('check verified purchase', error)
      return (data ?? []).length > 0
    },

    async upsert(tenantId, userId, fields) {
      // The payload has no reply columns, so an existing reply is kept.
      const { data, error } = await client
        .from('shop_reviews')
        .upsert(
          { tenant_id: tenantId, user_id: userId, rating: fields.rating, comment: fields.comment },
          { onConflict: 'tenant_id,user_id' },
        )
        .select(COLUMNS)
        .single()
      check('save review', error)
      return data as ReviewRow
    },

    async setReply(tenantId, reviewId, reply) {
      const { data, error } = await client
        .from('shop_reviews')
        .update({ reply, replied_at: new Date().toISOString() })
        .eq('tenant_id', tenantId)
        .eq('id', reviewId)
        .select(COLUMNS)
        .maybeSingle()
      check('save review reply', error)
      return (data as ReviewRow | null) ?? null
    },

    async readSetting(key) {
      const { data, error } = await client.from('app_settings').select('value').eq('key', key).maybeSingle()
      check('read app setting', error)
      return data?.value ?? null
    },
  }
}