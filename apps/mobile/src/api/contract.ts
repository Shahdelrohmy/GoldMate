// Types copied BY HAND from contracts/openapi.yaml (v1.8.0). Money is integer piasters (1 EGP = 100).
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

/** PATCH /vault/records/{id}: only the fields that change (at least one). */
export type GoldRecordUpdate = Partial<GoldRecordInput>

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
  /** Zakat rate in percent from app_settings (2.5). Never hard-code it in the app. */
  rate_pct?: number
  above_nisab: boolean
  hawl_start_gregorian?: string | null
  hawl_start_hijri?: string | null
  hawl_end_gregorian?: string | null
  hawl_end_hijri?: string | null
  days_remaining?: number | null
  is_due?: boolean
  is_estimate?: boolean
  zakat_due_piasters?: number | null
  /** Date of the newest "I paid zakat" record (YYYY-MM-DD), or null. Added in contract 1.7.0 (W3, B2). */
  last_paid_on?: string | null
  disclaimer?: string
}

/** Body of POST /zakat/payments (W3, B2). Date is Africa/Cairo, not in the future; amount is a positive whole number of piasters. */
export type ZakatPaymentInput = {
  paid_on: string
  amount_piasters: number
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

// POST /calculators/buy-sell. Prices are BEFORE the spread; sell_total applies it.
export type BuySellInput = { weight_g: number; karat: Karat; making_charge_piasters?: number | null }
export type BuySellDto = {
  pure_weight_g: number
  gram_price_piasters: number
  gold_value_piasters: number
  making_charge_piasters: number
  buy_total_piasters: number
  sell_total_piasters: number
  spread_piasters_per_gram: number
  is_estimate: boolean
}

// POST /calculators/break-even. purchase_price_piasters is the total paid, making charge included.
export type BreakEvenInput = { weight_g: number; karat: Karat; purchase_price_piasters: number }
export type BreakEvenDto = {
  pure_weight_g: number
  spread_piasters_per_gram: number
  break_even_gram24_piasters: number
  current_gram24_piasters: number
  /** break-even minus current; positive = the price still has to rise */
  difference_piasters: number
  is_estimate: boolean
}

export type ConsentType = 'privacy' | 'activity_tracking'
export type ConsentStateDto = {
  consent_type: ConsentType
  granted: boolean
  policy_version: string | null
  created_at: string | null
}

export type ShopDto = {
  id: string
  name: string
  address: string
  phone: string
  latitude?: number | null
  longitude?: number | null
  license_path: string
  status: 'pending' | 'approved' | 'rejected' | 'suspended'
  rejection_reason: string | null
  premium: { type: 'per_piece' | 'per_gram' | 'percent'; value: number } | null
  created_at: string
}

export type ShopPremiumDto = { type: 'per_piece' | 'per_gram' | 'percent'; value: number }

/** GET /shops/me/price-board. The API answers 409 premium_not_set before the premium is set, 404 price_unavailable without a price. */
export type PriceBoardDto = {
  fetched_at: string
  premium: ShopPremiumDto
  gram_price_piasters: Record<string, number>
  shop_gram_price_piasters: Record<string, number>
  is_estimate: boolean
}
