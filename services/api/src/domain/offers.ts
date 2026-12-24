// Temporary shop offers (W4). Pure function: no database, no HTTP, no clock.

export type Premium = { type: 'per_piece' | 'per_gram' | 'percent'; value: number }
export type OfferWindow = { premium_type: Premium['type']; premium_value: number; starts_at: string; ends_at: string }

/**
 * true when the offer counts now: it started, it did not end, and it still lowers the base premium.
 * The shop may change its premium after starting an offer; an offer of another type, or not lower, is ignored.
 * The effective premium of a shop is the offer value when this is true, otherwise the base value.
 */
export function isOfferRunning(offer: OfferWindow, base: Premium | null, now: Date): boolean {
  if (base === null || offer.premium_type !== base.type || offer.premium_value >= base.value) return false
  const time = now.getTime()
  return Date.parse(offer.starts_at) <= time && time < Date.parse(offer.ends_at)
}

/** Of several offers, the running one with the lowest premium (the best price for the customer), or null. */
export function bestRunningOffer<T extends OfferWindow>(offers: readonly T[], base: Premium | null, now: Date): T | null {
  let best: T | null = null
  for (const offer of offers) {
    if (!isOfferRunning(offer, base, now)) continue
    if (best === null || offer.premium_value < best.premium_value) best = offer
  }
  return best
}
