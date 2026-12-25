// Smart alerts (AI-02). Pure functions, no database, no HTTP.
// This is anomaly detection on PAST prices (a Z-score), NOT a price prediction and NOT buy/sell advice.

export const MIN_CHANGES = 8

export type PriceAlert = {
  kind: 'price_spike' | 'price_drop'
  /** Percent change of the latest step, 2 decimals. */
  change_pct: number
  /** How many standard deviations the latest step is from the usual step. */
  z: number
}

function mean(values: readonly number[]): number {
  return values.reduce((sum, v) => sum + v, 0) / values.length
}

/** Step-to-step percent changes of a price series (oldest first). Steps from a zero price are skipped. */
export function percentChanges(prices: readonly number[]): number[] {
  const result: number[] = []
  for (let i = 1; i < prices.length; i++) {
    const before = prices[i - 1] as number
    const after = prices[i] as number
    if (before > 0 && Number.isFinite(after)) result.push(((after - before) / before) * 100)
  }
  return result
}

/**
 * Compares the LAST change with all the changes before it.
 * Returns null when there is too little history, the history is flat (std = 0) or the move is normal.
 */
export function detectPriceAnomaly(prices: readonly number[], zThreshold: number): PriceAlert | null {
  const changes = percentChanges(prices)
  if (changes.length < MIN_CHANGES + 1) return null

  const latest = changes[changes.length - 1] as number
  const history = changes.slice(0, -1)
  const avg = mean(history)
  const variance = mean(history.map((c) => (c - avg) ** 2))
  const std = Math.sqrt(variance)
  if (std === 0) return null

  const z = (latest - avg) / std
  if (Math.abs(z) <= zThreshold) return null

  return {
    kind: latest > 0 ? 'price_spike' : 'price_drop',
    change_pct: Math.round(latest * 100) / 100,
    z: Math.round(z * 100) / 100,
  }
}

/** Instant, or ignore when the user already got `cap` alerts today. */
export function decide(sentToday: number, cap: number): 'instant' | 'ignore' {
  return sentToday < cap ? 'instant' : 'ignore'
}

/** How much the pure gold in the Vault moved in money, from the last two gram prices. Whole piasters. */
export function impactPiasters(pureGrams: number, previousGram24: number, latestGram24: number): number {
  return Math.round(pureGrams * (latestGram24 - previousGram24))
}
