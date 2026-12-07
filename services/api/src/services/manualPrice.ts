import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { saveGoldPrice } from '../db/goldPrices.js'
import { getLatestPriceSnapshot } from './prices.js'

// POST /admin/prices/manual (F-07): the Admin enters the price by hand when the price API is down.
// The maximums match the columns gold_prices.ounce_usd numeric(12, 4) and usd_egp numeric(10, 4).

export const manualPriceSchema = z.object({
  ounce_usd: z
    .number('ounce_usd must be a number')
    .min(0.0001, 'ounce_usd must be more than 0')
    .max(99_999_999, 'ounce_usd is too large'),
  usd_egp: z
    .number('usd_egp must be a number')
    .min(0.0001, 'usd_egp must be more than 0')
    .max(999_999, 'usd_egp is too large'),
})

export type ManualPriceInput = z.infer<typeof manualPriceSchema>

/** Saves a row with source "manual" and answers with the newest price, the same shape as /prices/latest. */
export async function saveManualPrice(client: SupabaseClient, input: ManualPriceInput) {
  await saveGoldPrice(client, { ounceUsd: input.ounce_usd, usdEgp: input.usd_egp }, 'manual')
  return getLatestPriceSnapshot(client)
}