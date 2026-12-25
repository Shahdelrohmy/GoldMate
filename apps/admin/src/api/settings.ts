// Admin settings. Real API by default for W4 (VITE_MOCK_SETTINGS=true brings the mock back). Contract 1.8.0.
// ⚠️ The shapes below follow the plan ("GET/PUT /admin/settings/{key}"). Check them against contracts/openapi.yaml when it lands:
//    GET -> { key, value }   PUT body -> { value }   (assumed; change only this file if the contract differs)
import { apiFetch } from '../lib/api'
import type { StringKey } from '../strings'

export const USE_MOCK_SETTINGS = import.meta.env.VITE_MOCK_SETTINGS === 'true'

export type SettingKey =
  | 'default_spread_piasters_per_gram'
  | 'local_market_premium_pct'
  | 'zakat_nisab_g'
  | 'zakat_rate'
  | 'qr_token_ttl_minutes'
  | 'deal_threshold_pct'
  | 'label_tolerance_pct'
  | 'rating_prior_mean'
  | 'rating_prior_weight'
  | 'low_star_weight'
  | 'price_lock_minutes'
  | 'alert_z_threshold'
  | 'alert_daily_cap'

export type SettingDef = {
  key: SettingKey
  label: StringKey
  help: StringKey
  /** Same rules as the API (services/vault.ts, marketPremium.ts, zakat.ts), so the form does not send what the server rejects. */
  isValid: (value: number) => boolean
}

export const SETTINGS: SettingDef[] = [
  { key: 'default_spread_piasters_per_gram', label: 'spreadLabel', help: 'spreadHelp', isValid: (v) => Number.isInteger(v) && v >= 0 },
  { key: 'local_market_premium_pct', label: 'premiumLabel', help: 'premiumHelp', isValid: (v) => v >= 0 && v <= 50 },
  { key: 'zakat_nisab_g', label: 'nisabLabel', help: 'nisabHelp', isValid: (v) => v > 0 },
  { key: 'zakat_rate', label: 'rateLabel', help: 'rateHelp', isValid: (v) => v > 0 && v <= 1 },
  // W4 keys. Rules copied from services/api/src/services/adminSettings.ts.
  { key: 'qr_token_ttl_minutes', label: 'qrTtlLabel', help: 'qrTtlHelp', isValid: (v) => Number.isInteger(v) && v >= 1 && v <= 60 },
  { key: 'deal_threshold_pct', label: 'dealLabel', help: 'dealHelp', isValid: (v) => v >= 0 && v <= 100 },
  { key: 'label_tolerance_pct', label: 'toleranceLabel', help: 'toleranceHelp', isValid: (v) => v >= 0 && v <= 100 },
  { key: 'rating_prior_mean', label: 'priorMeanLabel', help: 'priorMeanHelp', isValid: (v) => v >= 1 && v <= 5 },
  { key: 'rating_prior_weight', label: 'priorWeightLabel', help: 'priorWeightHelp', isValid: (v) => v >= 1 && v <= 1000 },
  { key: 'low_star_weight', label: 'lowStarLabel', help: 'lowStarHelp', isValid: (v) => v >= 1 && v <= 10 },
  // MVP keys (orders and notifications).
  { key: 'price_lock_minutes', label: 'priceLockLabel', help: 'priceLockHelp', isValid: (v) => Number.isInteger(v) && v >= 1 && v <= 60 },
  { key: 'alert_z_threshold', label: 'alertZLabel', help: 'alertZHelp', isValid: (v) => v >= 0.5 && v <= 10 },
  { key: 'alert_daily_cap', label: 'alertCapLabel', help: 'alertCapHelp', isValid: (v) => Number.isInteger(v) && v >= 1 && v <= 20 },
]

// Mock values: nisab and rate are the seed values of the migration; the spread is the mobile mock value; premium 0 = none.
const mockStore: Record<SettingKey, number> = {
  default_spread_piasters_per_gram: 5000,
  local_market_premium_pct: 0,
  zakat_nisab_g: 85,
  zakat_rate: 0.025,
  qr_token_ttl_minutes: 10,
  deal_threshold_pct: 10,
  label_tolerance_pct: 5,
  rating_prior_mean: 3.5,
  rating_prior_weight: 5,
  low_star_weight: 2,
  price_lock_minutes: 10,
  alert_z_threshold: 2,
  alert_daily_cap: 3,
}

const delay = (ms = 250) => new Promise((resolve) => setTimeout(resolve, ms))

export async function getSetting(key: SettingKey): Promise<number> {
  if (USE_MOCK_SETTINGS) {
    await delay()
    return mockStore[key]
  }
  const dto = await apiFetch<{ key: string; value: number }>(`/admin/settings/${key}`)
  return dto.value
}

export async function saveSetting(key: SettingKey, value: number): Promise<void> {
  if (USE_MOCK_SETTINGS) {
    await delay()
    mockStore[key] = value
    return
  }
  await apiFetch(`/admin/settings/${key}`, { method: 'PUT', body: { value } })
}
