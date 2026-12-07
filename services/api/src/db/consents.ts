import type { SupabaseClient } from '@supabase/supabase-js'

// consents queries (F-05). The client uses the secret key, which BYPASSES RLS:
// every query on consents MUST filter by user_id. The app can only read this table; the API appends rows.
// A row is never edited or deleted (service_role has only select and insert).

export type ConsentType = 'privacy' | 'activity_tracking'

export type ConsentRow = {
  consent_type: ConsentType
  granted: boolean
  policy_version: string
  created_at: string
}

export type ConsentsRepo = {
  /** Every row of one user, oldest first. */
  list(userId: string): Promise<ConsentRow[]>
  /** Appends one row and returns it. */
  add(userId: string, fields: Pick<ConsentRow, 'consent_type' | 'granted' | 'policy_version'>): Promise<ConsentRow>
  /** Raw value of one app_settings row, or null when the row is missing. */
  setting(key: string): Promise<unknown>
}

const COLUMNS = 'consent_type, granted, policy_version, created_at'

function check(what: string, error: { message: string } | null): void {
  if (error) throw new Error(`${what}: ${error.message}`)
}

export function createConsentsRepo(client: SupabaseClient): ConsentsRepo {
  return {
    async list(userId) {
      const { data, error } = await client
        .from('consents')
        .select(COLUMNS)
        .eq('user_id', userId)
        .order('created_at', { ascending: true })
      check('list consents', error)
      return (data ?? []) as ConsentRow[]
    },

    async add(userId, fields) {
      const { data, error } = await client
        .from('consents')
        .insert({ ...fields, user_id: userId })
        .select(COLUMNS)
        .single()
      check('add consent', error)
      return data as ConsentRow
    },

    async setting(key) {
      const { data, error } = await client.from('app_settings').select('value').eq('key', key).maybeSingle()
      check('read app setting', error)
      return data ? (data.value as unknown) : null
    },
  }
}