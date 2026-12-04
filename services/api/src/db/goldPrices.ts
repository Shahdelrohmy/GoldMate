import type { SupabaseClient } from '@supabase/supabase-js'

export type GoldPriceInput = {
  ounceUsd: number
  usdEgp: number
}

export type LatestGoldPrice = {
  fetchedAt: string
  ounceUsd: number
  usdEgp: number
  source: 'api' | 'manual'
}

/** Saves one raw price row. `source` is 'api' for the hourly job and 'manual' for the Admin fallback. */
export async function saveGoldPrice(
  client: SupabaseClient,
  prices: GoldPriceInput,
  source: 'api' | 'manual' = 'api',
): Promise<void> {
  const { error } = await client.from('gold_prices').insert({
    ounce_usd: prices.ounceUsd,
    usd_egp: prices.usdEgp,
    source,
  })

  if (error) {
    throw new Error(`Failed to save gold price: ${error.message}`)
  }
}

export async function getLatestGoldPrice(
  client: SupabaseClient,
): Promise<LatestGoldPrice | null> {
  const { data, error } = await client
    .from('gold_prices')
    .select('fetched_at, ounce_usd, usd_egp, source')
    .order('fetched_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (error) {
    throw new Error(`Failed to get latest gold price: ${error.message}`)
  }

  if (!data) {
    return null
  }

  return {
    fetchedAt: data.fetched_at,
    ounceUsd: Number(data.ounce_usd),
    usdEgp: Number(data.usd_egp),
    source: data.source as 'api' | 'manual',
  }
}

export type GoldPriceRow = {
  fetchedAt: string
  ounceUsd: number
  usdEgp: number
}

// Supabase returns at most 1000 rows per request (max_rows in supabase/config.jsonc),
// so a long history is read page by page.
const PAGE_SIZE = 1000
const MAX_PAGES = 20

/** All price rows from `sinceIso` until now, oldest first. */
export async function getGoldPricesSince(
  client: SupabaseClient,
  sinceIso: string,
): Promise<GoldPriceRow[]> {
  const rows: GoldPriceRow[] = []

  for (let page = 0; page < MAX_PAGES; page++) {
    const from = page * PAGE_SIZE

    const { data, error } = await client
      .from('gold_prices')
      .select('fetched_at, ounce_usd, usd_egp')
      .gte('fetched_at', sinceIso)
      .order('fetched_at', { ascending: true })
      .order('id', { ascending: true })
      .range(from, from + PAGE_SIZE - 1)

    if (error) {
      throw new Error(`Failed to get gold price history: ${error.message}`)
    }

    const batch = data ?? []

    for (const row of batch) {
      rows.push({
        fetchedAt: row.fetched_at,
        ounceUsd: Number(row.ounce_usd),
        usdEgp: Number(row.usd_egp),
      })
    }

    if (batch.length < PAGE_SIZE) {
      return rows
    }
  }

  throw new Error('Gold price history is too large to load')
}