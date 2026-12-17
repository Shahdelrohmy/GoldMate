// Admin making-charge ranges (A2). Same rules as PriceRangeInput in contracts/openapi.yaml; the server re-checks everything.
import { apiFetch } from '../lib/api'

export type PriceRangeInput = {
  piece_type: 'coin' | 'bar'
  min_weight_g: number
  max_weight_g: number
  min_pct: number
  max_pct: number
  source_note: string | null
}

export type PriceRange = PriceRangeInput & { id: string; updated_at: string }

/** Returns an error key (or null when valid). Mirrors the contract: max >= min, all >= 0. */
export function validateRange(r: PriceRangeInput): 'rangeInvalidNumbers' | 'rangeWeightOrder' | 'rangePctOrder' | null {
  const nums = [r.min_weight_g, r.max_weight_g, r.min_pct, r.max_pct]
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) return 'rangeInvalidNumbers'
  if (r.max_weight_g < r.min_weight_g) return 'rangeWeightOrder'
  if (r.max_pct < r.min_pct) return 'rangePctOrder'
  return null
}

export const listRanges = () => apiFetch<PriceRange[]>('/admin/price-ranges')
export const createRange = (body: PriceRangeInput) => apiFetch<PriceRange>('/admin/price-ranges', { method: 'POST', body })
export const updateRange = (id: string, body: Partial<PriceRangeInput>) =>
  apiFetch<PriceRange>(`/admin/price-ranges/${id}`, { method: 'PATCH', body })
export const deleteRange = (id: string) => apiFetch<void>(`/admin/price-ranges/${id}`, { method: 'DELETE' })
