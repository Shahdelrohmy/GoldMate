// Marketplace rules (F-24). Pure functions: no database, no HTTP, no clock.
import type { Premium } from './offers.js'

export type Location = { latitude: number; longitude: number }
export type ComparisonLabel = 'below' | 'at' | 'above' | 'not_enough_data'
export type SortKey = 'nearest' | 'lowest_premium' | 'price_for_weight' | 'deals' | 'rating' | 'popular'

/** Fewer shops of one premium type than this gives no comparison. */
export const MIN_SHOPS_TO_COMPARE = 3

const EARTH_RADIUS_KM = 6371

/** Haversine distance in km, 1 decimal. */
export function distanceKm(a: Location, b: Location): number {
  const rad = (deg: number) => (deg * Math.PI) / 180
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2
  return Math.round(2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h))) * 10) / 10
}

export function median(values: readonly number[]): number {
  if (values.length === 0) throw new RangeError('median needs at least one value')
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 1 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2
}

/**
 * Compares a premium with the median of the same premium type. `sameType` includes the shop itself.
 * at: within tolerancePct of the median. Strong Deal: MORE than dealPct below the median.
 */
export function comparePremium(
  value: number,
  sameType: readonly number[],
  tolerancePct: number,
  dealPct: number,
): { label: ComparisonLabel; isStrongDeal: boolean } {
  if (sameType.length < MIN_SHOPS_TO_COMPARE) return { label: 'not_enough_data', isStrongDeal: false }
  const mid = median(sameType)
  // Multiplied by 100 instead of dividing, so the edges stay exact.
  const scaled = value * 100
  let label: ComparisonLabel = 'at'
  if (scaled < mid * (100 - tolerancePct)) label = 'below'
  else if (scaled > mid * (100 + tolerancePct)) label = 'above'
  return { label, isStrongDeal: scaled < mid * (100 - dealPct) }
}

export type SortableShop = {
  name: string
  distance_km: number | null
  premium: Premium | null
  price_for_weight_piasters: number | null
  is_strong_deal: boolean
  active_offer: object | null
  rating: number | null
  reviews_count: number
}

/** Bigger first, null last. */
function byNumberDesc(a: number | null, b: number | null): number {
  if (a === null || b === null) return Number(a === null) - Number(b === null)
  return b - a
}

/** Smaller first, null last. */
function byNumber(a: number | null, b: number | null): number {
  if (a === null || b === null) return Number(a === null) - Number(b === null)
  return a - b
}

/**
 * Sorted copy. Ties go to the nearest shop, then the name.
 * rating: higher rating first, unrated shops last.
 * popular: more reviews first, then higher rating.
 */
export function sortShops<T extends SortableShop>(shops: readonly T[], sort: SortKey): T[] {
  const dealRank = (s: T) => (s.is_strong_deal ? 0 : s.active_offer ? 1 : 2)
  const main = (a: T, b: T): number => {
    if (sort === 'lowest_premium') return byNumber(a.premium?.value ?? null, b.premium?.value ?? null)
    if (sort === 'price_for_weight') return byNumber(a.price_for_weight_piasters, b.price_for_weight_piasters)
    if (sort === 'deals') return dealRank(a) - dealRank(b)
    if (sort === 'rating') return byNumberDesc(a.rating, b.rating)
    if (sort === 'popular') return b.reviews_count - a.reviews_count || byNumberDesc(a.rating, b.rating)
    return 0
  }
  return [...shops].sort(
    (a, b) => main(a, b) || byNumber(a.distance_km, b.distance_km) || a.name.localeCompare(b.name),
  )
}
