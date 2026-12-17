// Admin gold prices (A3): latest snapshot (GET /prices/latest) and manual entry (POST /admin/prices/manual).
import { apiFetch } from '../lib/api'

export type PriceSnapshot = {
  fetched_at: string
  ounce_usd: number
  usd_egp: number
  gram_price_piasters: { '24': number; '21': number; '18': number }
  source: 'api' | 'manual'
  is_estimate: boolean
}

export const getLatestPrice = () => apiFetch<PriceSnapshot>('/prices/latest')
export const postManualPrice = (body: { ounce_usd: number; usd_egp: number }) =>
  apiFetch<PriceSnapshot>('/admin/prices/manual', { method: 'POST', body })
