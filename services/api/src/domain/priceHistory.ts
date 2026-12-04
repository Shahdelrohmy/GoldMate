// Pure helpers for the price history chart (F-07). No database, no HTTP.
// The history is the market price BEFORE the Spread (contract v1.2.0).

export type HistoryRange = '1W' | '1M' | '3M' | '1Y'

const DAY_MS = 24 * 60 * 60 * 1000

const RANGE_DAYS: Record<HistoryRange, number> = {
  '1W': 7,
  '1M': 30,
  '3M': 90,
  '1Y': 365,
}

export type HistoryPoint = {
  at: string
  gram_price_piasters: number
}

/** The start of the window: `now` minus 7, 30, 90 or 365 days. */
export function rangeStart(range: HistoryRange, now: Date): Date {
  return new Date(now.getTime() - RANGE_DAYS[range] * DAY_MS)
}

/** 1W and 1M keep every point. 3M and 1Y keep one point per day. */
export function usesDailyPoints(range: HistoryRange): boolean {
  return range === '3M' || range === '1Y'
}

/**
 * Keeps the last point of each UTC day.
 * The input must already be in time order (oldest first).
 */
export function keepLastPointPerDay(points: readonly HistoryPoint[]): HistoryPoint[] {
  const result: HistoryPoint[] = []
  let lastDay = ''

  for (const point of points) {
    const day = new Date(point.at).toISOString().slice(0, 10)

    if (day === lastDay) {
      result[result.length - 1] = point
    } else {
      result.push(point)
      lastDay = day
    }
  }

  return result
}

/**
 * Percent change from the first value to the last value, rounded to 2 decimals.
 * Returns null when it cannot be calculated (first value is zero or not a number).
 */
export function changePct(first: number, last: number): number | null {
  if (!Number.isFinite(first) || !Number.isFinite(last) || first <= 0) {
    return null
  }

  const rounded = Math.round(((last - first) / first) * 10000) / 100

  // Avoid returning -0.
  return rounded === 0 ? 0 : rounded
}