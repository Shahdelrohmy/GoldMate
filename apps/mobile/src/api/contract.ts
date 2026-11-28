// Types copied BY HAND from contracts/openapi.yaml (v1). Money is integer piasters (1 EGP = 100).
// If the contract changes, change this file in the same PR.
export type Karat = 24 | 21 | 18

export type PriceSnapshot = {
  fetched_at: string
  ounce_usd: number
  usd_egp: number
  gram_price_piasters: { '24': number; '21': number; '18': number }
  source?: 'api' | 'manual'
  is_estimate: boolean
}

export type PriceHistory = {
  karat: number
  points: { at: string; gram_price_piasters: number }[]
}

export type HistoryRange = '1W' | '1M' | '3M' | '1Y'

export type GoldRecordInput = {
  piece_type: 'coin' | 'bar' | 'jewelry'
  karat: Karat
  weight_g: number
  price_piasters: number
  making_charge_piasters?: number | null
  purchased_on: string
  shop_name?: string | null
  invoice_image_path?: string | null
}

export type GoldRecord = GoldRecordInput & {
  id: string
  source: 'manual' | 'ai_extracted_reviewed' | 'shop_verified'
  created_at: string
}

export type VaultSummaryDto = {
  total_weight_g: number
  pure_weight_g: number
  total_invested_piasters: number
  average_cost_per_gram_piasters: number | null
  current_value_piasters: number
  selling_value_piasters: number
  profit_loss_piasters: number
  break_even_price_per_gram_piasters: number | null
  return_pct?: number | null
  is_estimate: boolean
}

export type ZakatStatusDto = {
  pure_weight_g: number
  nisab_g: number
  above_nisab: boolean
  hawl_start_gregorian?: string | null
  hawl_start_hijri?: string | null
  days_remaining?: number | null
  zakat_due_piasters?: number | null
  disclaimer?: string
}

export type MakingChargeDto = {
  gold_value_piasters: number
  total_making_piasters: number
  making_per_gram_piasters: number
  is_estimate: boolean
}

export type PriceCheckDto = {
  status: 'ok' | 'high' | 'low'
  making_pct: number
  range_min_pct: number
  range_max_pct: number
}
