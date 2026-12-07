import type { SupabaseClient } from '@supabase/supabase-js'

// Account queries (F-05): export everything about one user, and delete the user.
// The client uses the secret key, which BYPASSES RLS: every query MUST filter by user id.

export type AccountExport = {
  profile: Record<string, unknown>
  gold_records: Record<string, unknown>[]
  zakat_state: Record<string, unknown> | null
  zakat_payments: Record<string, unknown>[]
}

export type AccountRepo = {
  /** Profile, gold_records, zakat_state and zakat_payments of one user (consents are read by the consents repo). */
  exportData(userId: string): Promise<AccountExport>
  /** Deletes every file in invoices/<userId>/. */
  removeInvoices(userId: string): Promise<void>
  /** Deletes the user in Supabase Auth. The cascade removes the rows. */
  deleteUser(userId: string): Promise<void>
}

function check(what: string, error: { message: string } | null): void {
  if (error) throw new Error(`${what}: ${error.message}`)
}

export function createAccountRepo(client: SupabaseClient): AccountRepo {
  return {
    async exportData(userId) {
      const [profile, records, state, payments] = await Promise.all([
        client.from('profiles').select('*').eq('id', userId).maybeSingle(),
        client.from('gold_records').select('*').eq('owner_id', userId).order('created_at', { ascending: true }),
        client.from('zakat_state').select('*').eq('user_id', userId).maybeSingle(),
        client.from('zakat_payments').select('*').eq('user_id', userId),
      ])
      check('export profile', profile.error)
      check('export gold_records', records.error)
      check('export zakat_state', state.error)
      check('export zakat_payments', payments.error)
      return {
        profile: (profile.data as Record<string, unknown> | null) ?? {},
        gold_records: (records.data ?? []) as Record<string, unknown>[],
        zakat_state: (state.data as Record<string, unknown> | null) ?? null,
        zakat_payments: (payments.data ?? []) as Record<string, unknown>[],
      }
    },

    async removeInvoices(userId) {
      const bucket = client.storage.from('invoices')
      const { data, error } = await bucket.list(userId, { limit: 1000 })
      check('list invoice images', error)
      const paths = (data ?? []).map((f) => `${userId}/${f.name}`)
      if (paths.length === 0) return
      const removed = await bucket.remove(paths)
      check('delete invoice images', removed.error)
    },

    async deleteUser(userId) {
      const { error } = await client.auth.admin.deleteUser(userId)
      check('delete user', error)
    },
  }
}
