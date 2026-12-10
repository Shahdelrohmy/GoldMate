// Admin settings (W3). Mock until the TL merges GET/PUT /admin/settings/{key} (contract 1.7.0).
// ⚠️ The shapes below follow the plan ("GET/PUT /admin/settings/{key}"). Check them against contracts/openapi.yaml when it lands:
//    GET -> { key, value }   PUT body -> { value }   (assumed; change only this file if the contract differs)
import { apiFetch } from '../lib/api'
import type { StringKey } from '../strings'

export const USE_MOCK_SETTINGS = import.meta.env.VITE_MOCK_SETTINGS !== 'false'

export type SettingKey = 'default_spread_piasters_per_gram' | 'local_market_premium_pct' | 'zakat_nisab_g' | 'zakat_rate'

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
]

// Mock values: nisab and rate are the seed values of the migration; the spread is the mobile mock value; premium 0 = none.
const mockStore: Record<SettingKey, number> = {
  default_spread_piasters_per_gram: 5000,
  local_market_premium_pct: 0,
  zakat_nisab_g: 85,
  zakat_rate: 0.025,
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
