import { AppError } from '../middleware/error.js'

// The local market premium (F-07): how much higher the Egyptian market gram price is than the international price
// (ounce x USD/EGP / 31.1035). A percentage in app_settings, edited by the Admin, never hard-coded.

export const PREMIUM_SETTING_KEY = 'local_market_premium_pct'

/** Highest value the API accepts. A guard against a typo in the setting (e.g. 334 instead of 3.34). */
export const MAX_PREMIUM_PCT = 50

/**
 * Missing (null) means no premium yet: 0, the international price. A value that is not a number from 0 to 50 is a
 * broken setting: 500, never guessed (same rule as the Spread).
 */
export function parsePremiumPct(raw: unknown): number {
  if (raw === null || raw === undefined) return 0

  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0 || raw > MAX_PREMIUM_PCT) {
    console.error(`app_settings.${PREMIUM_SETTING_KEY} must be a number from 0 to ${MAX_PREMIUM_PCT}`)
    throw new AppError(500, 'internal_error', 'Something went wrong')
  }

  return raw
}

export async function readPremiumPct(readSetting: (key: string) => Promise<unknown>): Promise<number> {
  return parsePremiumPct(await readSetting(PREMIUM_SETTING_KEY))
}
