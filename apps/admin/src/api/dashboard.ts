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

// GET /admin/stats (contract 1.9.0): counts and sums only, no personal data.
export type AdminStats = {
  users: { total: number; individuals: number; shops: number; admins: number; new_last_7_days: number }
  shops: { pending: number; approved: number; rejected: number; suspended: number }
  catalog: { products: number; vault_records: number; reviews: number }
  invoices: { issued: number; redeemed: number; pending: number; expired: number }
  sales: { count: number; weight_g: number; amount_piasters: number }
  sales_by_day: { day: string; count: number; amount_piasters: number }[]
}

export const getAdminStats = () => apiFetch<AdminStats>('/admin/stats')
