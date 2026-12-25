import type { SupabaseClient } from '@supabase/supabase-js'
import { getGoldPricesSince } from './goldPrices.js'

// user_notifications queries (AI-02). The client uses the secret key, which BYPASSES RLS:
// every query MUST filter by user_id.

export type NotificationKind = 'price_spike' | 'price_drop' | 'order_update' | 'review_reply' | 'strong_deal'

export type NotificationRow = {
  id: string
  kind: NotificationKind
  data: Record<string, unknown>
  created_at: string
  read_at: string | null
}

export type PricePoint = { at: string; ounceUsd: number; usdEgp: number }

export type NotificationsRepo = {
  /** Price rows from `sinceIso`, oldest first. */
  prices(sinceIso: string): Promise<PricePoint[]>
  /** Weighed pure-24K-equivalent grams in the user's Vault, as a list of {weight_g, karat}. */
  holdings(userId: string): Promise<{ weight_g: number; karat: 24 | 21 | 18 }[]>
  /** Adds one notification. false = the same dedupe_key already exists for this user. */
  insert(userId: string, kind: NotificationKind, data: Record<string, unknown>, dedupeKey: string): Promise<boolean>
  /** How many notifications of these kinds the user got since `sinceIso`. */
  countSince(userId: string, kinds: NotificationKind[], sinceIso: string): Promise<number>
  /** Newest first. */
  list(userId: string, limit: number): Promise<NotificationRow[]>
  markRead(userId: string, id: string | null, at: string): Promise<void>
  setting(key: string): Promise<unknown>
}

function check(action: string, error: { message: string } | null): void {
  if (error) throw new Error(`Failed to ${action}: ${error.message}`)
}

export function createNotificationsRepo(client: SupabaseClient): NotificationsRepo {
  const table = () => client.from('user_notifications')
  return {
    async prices(sinceIso) {
      const rows = await getGoldPricesSince(client, sinceIso)
      return rows.map((r) => ({ at: r.fetchedAt, ounceUsd: r.ounceUsd, usdEgp: r.usdEgp }))
    },
    async holdings(userId) {
      const { data, error } = await client.from('gold_records').select('weight_g, karat').eq('owner_id', userId)
      check('read holdings', error)
      return (data ?? []).map((r) => ({ weight_g: Number(r.weight_g), karat: Number(r.karat) as 24 | 21 | 18 }))
    },
    async insert(userId, kind, data, dedupeKey) {
      const { error } = await table().insert({ user_id: userId, kind, data, dedupe_key: dedupeKey })
      if (error?.code === '23505') return false
      check('insert notification', error)
      return true
    },
    async countSince(userId, kinds, sinceIso) {
      const { count, error } = await table()
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .in('kind', kinds)
        .gte('created_at', sinceIso)
      check('count notifications', error)
      return count ?? 0
    },
    async list(userId, limit) {
      const { data, error } = await table()
        .select('id, kind, data, created_at, read_at')
        .eq('user_id', userId)
        .order('created_at', { ascending: false })
        .limit(limit)
      check('list notifications', error)
      return (data ?? []) as NotificationRow[]
    },
    async markRead(userId, id, at) {
      let query = table().update({ read_at: at }).eq('user_id', userId).is('read_at', null)
      if (id) query = query.eq('id', id)
      const { error } = await query
      check('mark notifications read', error)
    },
    async setting(key) {
      const { data, error } = await client.from('app_settings').select('value').eq('key', key).maybeSingle()
      check('read app setting', error)
      return data ? (data.value as unknown) : null
    },
  }
}
