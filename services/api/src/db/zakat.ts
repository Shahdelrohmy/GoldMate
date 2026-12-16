import type { SupabaseClient } from '@supabase/supabase-js'
import type { StoredHawl } from '../domain/zakat.js'

// zakat_state and zakat_payments queries (F-14). The client uses the secret key, which BYPASSES RLS:
// every query MUST filter by user_id. The app can only read these tables; the API writes them.

export type ActiveHawlRow = { userId: string; hawlStartOn: string }

export type ZakatRepo = {
  /** null = the user has no zakat_state row yet. */
  getHawl(userId: string): Promise<StoredHawl>
  /** hawlStartOn null = the hawl was reset. Creates the row when it does not exist. */
  saveHawlStart(userId: string, hawlStartOn: string | null): Promise<void>
  /** Records one "I paid zakat" row. It never touches zakat_state (the hawl). */
  addPayment(userId: string, paidOn: string, amountPiasters: number): Promise<void>
  /** Date (YYYY-MM-DD) of the newest payment of this user, or null when there is none. */
  lastPaidOn(userId: string): Promise<string | null>
  /** SYSTEM use only (the reminder job): every user whose hawl is running. NOT filtered by user_id, on purpose. */
  listActiveHawls(): Promise<ActiveHawlRow[]>
}

function check(what: string, error: { message: string } | null): void {
  if (error) throw new Error(`${what}: ${error.message}`)
}

export function createZakatRepo(client: SupabaseClient): ZakatRepo {
  return {
    async getHawl(userId) {
      const { data, error } = await client
        .from('zakat_state')
        .select('hawl_start_on')
        .eq('user_id', userId)
        .maybeSingle()
      check('read zakat state', error)
      return data ? { hawlStartOn: (data.hawl_start_on as string | null) ?? null } : null
    },

    async saveHawlStart(userId, hawlStartOn) {
      const { error } = await client
        .from('zakat_state')
        .upsert({ user_id: userId, hawl_start_on: hawlStartOn }, { onConflict: 'user_id' })
      check('save zakat state', error)
    },

    async addPayment(userId, paidOn, amountPiasters) {
      const { error } = await client
        .from('zakat_payments')
        .insert({ user_id: userId, paid_on: paidOn, amount_piasters: amountPiasters })
      check('save zakat payment', error)
    },

    async lastPaidOn(userId) {
      const { data, error } = await client
        .from('zakat_payments')
        .select('paid_on')
        .eq('user_id', userId)
        .order('paid_on', { ascending: false })
        .limit(1)
        .maybeSingle()
      check('read last zakat payment', error)
      return data ? (data.paid_on as string) : null
    },

    async listActiveHawls() {
      const { data, error } = await client
        .from('zakat_state')
        .select('user_id, hawl_start_on')
        .not('hawl_start_on', 'is', null)
      check('read active hawls', error)
      return (data ?? []).map((r) => ({ userId: r.user_id as string, hawlStartOn: r.hawl_start_on as string }))
    },
  }
}