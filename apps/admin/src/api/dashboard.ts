// Admin dashboard data. Only existing endpoints: price history (GET /prices/history) and the lists the other pages already use.
import { apiFetch } from '../lib/api'

export type PriceRangeKey = '1W' | '1M' | '3M'
export type PriceHistory = {
  karat: number
  change_pct: number | null
  points: { at: string; gram_price_piasters: number }[]
}

export const getPriceHistory = (karat: 24 | 21 | 18, range: PriceRangeKey) =>
  apiFetch<PriceHistory>(`/prices/history?karat=${karat}&range=${range}`)
