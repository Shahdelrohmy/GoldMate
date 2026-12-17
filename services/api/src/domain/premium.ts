// Shop premium (F-19). Pure functions: no database, no HTTP, no clock. Money = integer piasters.
// The shop premium is the shop's own margin. It is NOT the local market premium, which is already inside the market price.
import { goldValuePiasters, KARATS, type Karat } from './gold.js'
import { isOfferRunning, type OfferWindow, type Premium } from './offers.js'

export type GramPrices = Record<`${Karat}`, number>

/** The premium that counts now: the running offer, otherwise the base premium. null = the shop set no premium. */
export function effectivePremium(base: Premium | null, offer: OfferWindow | null, now: Date): Premium | null {
  if (base === null || offer === null || !isOfferRunning(offer, base, now)) return base
  return { type: base.type, value: offer.premium_value }
}

/**
 * Shop price of one gram, rounded to whole piasters, half up.
 * per_gram: market + value. percent: market x (1 + value / 100). per_piece: market (added once per piece).
 */
export function shopGramPricePiasters(marketGramPiasters: number, premium: Premium): number {
  let result = marketGramPiasters
  if (premium.type === 'per_gram') result = Math.round(marketGramPiasters + premium.value)
  if (premium.type === 'percent') {
    // The value has at most 2 decimals, so it is turned into whole hundredths to keep the math exact.
    const hundredths = Math.round(premium.value * 100)
    result = Math.round((marketGramPiasters * (10_000 + hundredths)) / 10_000)
  }

  if (!Number.isSafeInteger(result) || result < 0) {
    throw new RangeError('calculated shop price is outside the safe integer range')
  }
  return result
}

export function shopGramPrices(market: GramPrices, premium: Premium): GramPrices {
  const prices = { ...market }
  for (const karat of KARATS) prices[`${karat}`] = shopGramPricePiasters(market[`${karat}`], premium)
  return prices
}

/**
 * Price of one catalog piece: live gold value + shop premium, whole piasters, half up.
 * per_piece: + value. per_gram: + value x the real weight. percent: gold value x (1 + value / 100).
 */
export function productPricePiasters(weightG: number, karat: Karat, gram24Piasters: number, premium: Premium): number {
  const gold = goldValuePiasters(weightG, karat, gram24Piasters)
  let result = gold
  if (premium.type === 'per_piece') result = Math.round(gold + premium.value)
  // Weight has at most 3 decimals: whole milligrams keep the math exact.
  if (premium.type === 'per_gram') result = gold + Math.round((premium.value * Math.round(weightG * 1000)) / 1000)
  if (premium.type === 'percent') result = Math.round((gold * (10_000 + Math.round(premium.value * 100))) / 10_000)

  if (!Number.isSafeInteger(result)) {
    throw new RangeError('calculated product price is outside the safe integer range')
  }
  return result
}
