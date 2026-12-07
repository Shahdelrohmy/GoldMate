import type { SupabaseClient } from '@supabase/supabase-js'

// price_ranges queries (F-16). Shared reference data (not per user), edited by the Admin.

export type PriceRange = { minPct: number; maxPct: number }

export type PriceRangesRepo = {
  /**
   * The range whose weight bracket contains the weight (edges included), or null when there is none.
   * If brackets overlap, the one with the highest min weight wins (the narrowest bracket).
   */
  find(pieceType: 'coin' | 'bar', weightG: number): Promise<PriceRange | null>
}

export function createPriceRangesRepo(client: SupabaseClient): PriceRangesRepo {
  return {
    async find(pieceType, weightG) {
      const { data, error } = await client
        .from('price_ranges')
        .select('min_pct, max_pct')
        .eq('piece_type', pieceType)
        .lte('min_weight_g', weightG)
        .gte('max_weight_g', weightG)
        .order('min_weight_g', { ascending: false })
        .limit(1)
        .maybeSingle()
      if (error) throw new Error(`read price range: ${error.message}`)
      return data ? { minPct: Number(data.min_pct), maxPct: Number(data.max_pct) } : null
    },
  }
}
