// M2 (W4): the Marketplace list for customers (F-24, M-3 and M-6). Shapes follow contracts/openapi.yaml 1.8.0.
// The Backend does the distance, the median and the sorting: the app only sends the choice and shows the answer.
import { apiFetch } from './client'
import type { Coords, MarketplaceOffer, MarketplaceProductCard, MarketplaceShop, PremiumType } from './marketplace'

export type MarketplaceSort = 'nearest' | 'lowest_premium' | 'price_for_weight' | 'deals' | 'rating' | 'popular'

export type MarketplaceQuery = {
  sort: MarketplaceSort
  at?: Coords
  /** Required by the API when sort = lowest_premium. */
  premiumType?: PremiumType
  /** Required by the API when sort = price_for_weight (karat and weight together). */
  karat?: 24 | 21 | 18
  weightG?: number
  /** Search in the shop name and address. */
  q?: string
}

/** True when the sort has everything the API needs (the API answers 400 otherwise). */
export function isQueryComplete(q: MarketplaceQuery): boolean {
  if (q.sort === 'lowest_premium') return q.premiumType !== undefined
  if (q.sort === 'price_for_weight') return q.karat !== undefined && q.weightG !== undefined && q.weightG > 0
  return true
}

function toSearch(q: MarketplaceQuery): string {
  const params: string[] = [`sort=${q.sort}`]
  if (q.at) params.push(`lat=${q.at.lat}`, `lng=${q.at.lng}`) // sent together, never stored (contract)
  if (q.sort === 'lowest_premium' && q.premiumType) params.push(`premium_type=${q.premiumType}`)
  if (q.sort === 'price_for_weight' && q.karat !== undefined && q.weightG !== undefined) params.push(`karat=${q.karat}`, `weight_g=${q.weightG}`)
  if (q.q && q.q.trim()) params.push(`q=${encodeURIComponent(q.q.trim())}`)
  return params.join('&')
}

export const getMarketplaceShops = (q: MarketplaceQuery) => apiFetch<MarketplaceShop[]>(`/marketplace/shops?${toSearch(q)}`)

/** Strong Deals and shops with a running offer. */
export const getMarketplaceDeals = (at?: Coords) =>
  apiFetch<MarketplaceShop[]>(at ? `/marketplace/deals?lat=${at.lat}&lng=${at.lng}` : '/marketplace/deals')

export type ProductSort = 'best_selling' | 'newest' | 'price_asc' | 'price_desc' | 'offers'

/** Products of all approved shops (photo, live price, shop, how many times it was bought). */
export function getMarketplaceProducts(q: { q?: string; sort?: ProductSort; pieceType?: 'coin' | 'bar' | 'jewelry'; limit?: number } = {}) {
  const params: string[] = [`sort=${q.sort ?? 'best_selling'}`, `limit=${q.limit ?? 50}`]
  if (q.q && q.q.trim()) params.push(`q=${encodeURIComponent(q.q.trim())}`)
  if (q.pieceType) params.push(`piece_type=${q.pieceType}`)
  return apiFetch<MarketplaceProductCard[]>(`/marketplace/products?${params.join('&')}`)
}

/** Running offers of all approved shops, the biggest saving first. */
export const getMarketplaceOffers = () => apiFetch<MarketplaceOffer[]>('/marketplace/offers')
