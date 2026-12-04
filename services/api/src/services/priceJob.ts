import cron from 'node-cron'
import type { GoldPriceInput } from '../db/goldPrices.js'

// The hourly price job (F-07): fetch the ounce price and USD/EGP, save a new row in gold_prices.
// When a source is down the job only logs it: the old price stays, and /prices/latest shows its fetched_at.

/** Minute 0 of every hour. */
export const PRICE_JOB_SCHEDULE = '0 * * * *'

export type PriceJobDeps = {
  fetchPrices: () => Promise<GoldPriceInput>
  save: (prices: GoldPriceInput) => Promise<void>
}

/** One update. Never throws: true = saved, false = failed (and logged). */
export async function refreshPrices(deps: PriceJobDeps): Promise<boolean> {
  try {
    const prices = await deps.fetchPrices()
    await deps.save(prices)
    return true
  } catch (error) {
    console.error(`Hourly price update failed: ${error instanceof Error ? error.message : 'unknown error'}`)
    return false
  }
}

/** Starts the hourly schedule. It does not run once at startup, so restarting the server does not call the price APIs. */
export function startPriceJob(deps: PriceJobDeps, schedule: string = PRICE_JOB_SCHEDULE) {
  return cron.schedule(schedule, async () => {
    await refreshPrices(deps)
  })
}