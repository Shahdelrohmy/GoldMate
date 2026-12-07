import type { SupabaseClient } from '@supabase/supabase-js'
import { vi } from 'vitest'

/**
 * Wraps a fake Supabase client so that from('app_settings') answers like the real table
 * (select('value').eq('key', k).maybeSingle()), while every other table keeps the original fake.
 * Missing keys answer "no row", which means no local market premium.
 */
export function withSettings(client: SupabaseClient, settings: Record<string, unknown> = {}): SupabaseClient {
  const original = client.from.bind(client)

  return {
    from: vi.fn((table: string) => {
      if (table !== 'app_settings') return original(table)

      let key = ''
      const builder = {
        select: () => builder,
        eq: (_column: string, value: string) => {
          key = value
          return builder
        },
        maybeSingle: async () => ({ data: key in settings ? { value: settings[key] } : null, error: null }),
      }
      return builder
    }),
  } as unknown as SupabaseClient
}
