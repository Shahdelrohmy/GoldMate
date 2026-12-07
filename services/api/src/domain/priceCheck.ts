// Price Reasonableness Check (F-16). Pure functions, no database. Calculation only, no AI, no judgment on the shop.

export type PriceCheckStatus = 'ok' | 'high' | 'low'

/** Making charge as a percentage of the gold value, rounded to 2 decimals. Same definition as the table price_ranges. */
export function makingPct(makingChargePiasters: number, goldValuePiasters: number): number {
  if (!Number.isFinite(makingChargePiasters) || makingChargePiasters < 0) {
    throw new RangeError('makingChargePiasters must be 0 or more')
  }

  if (!Number.isFinite(goldValuePiasters) || goldValuePiasters <= 0) {
    throw new RangeError('goldValuePiasters must be more than 0')
  }

  return Math.round((makingChargePiasters / goldValuePiasters) * 100 * 100) / 100
}

/** Below the range = low, above = high, inside (edges included) = ok. */
export function classifyMakingPct(pct: number, minPct: number, maxPct: number): PriceCheckStatus {
  if (pct < minPct) return 'low'
  if (pct > maxPct) return 'high'
  return 'ok'
}
