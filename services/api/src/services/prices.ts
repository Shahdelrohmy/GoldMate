import type { SupabaseClient } from '@supabase/supabase-js'
import {
  gramPrice24Piasters,
  gramPricePiasters,
  type Karat,
} from '../domain/gold.js'
import {
  changePct,
  keepLastPointPerDay,
  rangeStart,
  usesDailyPoints,
  type HistoryPoint,
  type HistoryRange,
} from '../domain/priceHistory.js'
import { getGoldPricesSince, getLatestGoldPrice } from '../db/goldPrices.js'
import { AppError } from '../middleware/error.js'
import { readPremiumPct } from './marketPremium.js'

// The premium is read from app_settings on every request, so it is always the latest Admin value.
async function currentPremiumPct(client: SupabaseClient): Promise<number> {
  return readPremiumPct(async (key) => {
    const { data, error } = await client.from('app_settings').select('value').eq('key', key).maybeSingle()
    if (error) throw new Error(`read app setting: ${error.message}`)
    return data?.value ?? null
  })
}

export async function getLatestPriceSnapshot(client: SupabaseClient) {
  const latestPrice = await getLatestGoldPrice(client)

  if (!latestPrice) {
    throw new AppError(
      404,
      'price_unavailable',
      'No price data available',
    )
  }

  const gram24 = gramPrice24Piasters(
    latestPrice.ounceUsd,
    latestPrice.usdEgp,
    await currentPremiumPct(client),
  )

  return {
    fetched_at: latestPrice.fetchedAt,
    ounce_usd: latestPrice.ounceUsd,
    usd_egp: latestPrice.usdEgp,
    gram_price_piasters: {
      '24': gram24,
      '21': gramPricePiasters(gram24, 21),
      '18': gramPricePiasters(gram24, 18),
    },
    source: latestPrice.source,
    is_estimate: true,
  }
}

// Price history for one karat. Market price BEFORE the Spread (contract v1.2.0).
// `now` is a parameter only so tests can fix the date.
export async function getPriceHistory(
  client: SupabaseClient,
  karat: Karat,
  range: HistoryRange,
  now: Date = new Date(),
) {
  const rows = await getGoldPricesSince(
    client,
    rangeStart(range, now).toISOString(),
  )
  const premiumPct = await currentPremiumPct(client)

  const allPoints: HistoryPoint[] = rows.map((row) => ({
    at: row.fetchedAt,
    gram_price_piasters: gramPricePiasters(
      gramPrice24Piasters(row.ounceUsd, row.usdEgp, premiumPct),
      karat,
    ),
  }))

  const points = usesDailyPoints(range)
    ? keepLastPointPerDay(allPoints)
    : allPoints

  const first = points[0]
  const last = points[points.length - 1]

  return {
    karat,
    points,
    change_pct:
      first && last && points.length > 1
        ? changePct(first.gram_price_piasters, last.gram_price_piasters)
        : null,
  }
}