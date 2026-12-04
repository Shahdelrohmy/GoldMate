import type { SupabaseClient } from '@supabase/supabase-js'
import type { StoredHawl } from '../domain/zakat.js'

// zakat_state queries (F-14). The client uses the secret key, which BYPASSES RLS:
// every query MUST filter by user_id. The app can only read this table; the API writes it.

export type ZakatRepo = {
  /** null = the user has no zakat_state row yet. */
  getHawl(userId: string): Promise<StoredHawl>
  /** hawlStartOn null = the hawl was reset. Creates the row when it does not exist. */
  saveHawlStart(userId: string, hawlStartOn: string | null): Promise<void>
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
  }
}