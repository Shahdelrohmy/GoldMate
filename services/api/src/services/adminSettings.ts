import { z } from 'zod'
import type { AdminRepo, SettingRow } from '../db/admin.js'
import { MAX_QR_TTL_MINUTES, MIN_QR_TTL_MINUTES } from '../domain/invoiceToken.js'
import { AppError } from '../middleware/error.js'
import { QR_TTL_SETTING_KEY } from './invoices.js'
import { MAX_PREMIUM_PCT, PREMIUM_SETTING_KEY } from './marketPremium.js'
import { SPREAD_SETTING_KEY } from './vault.js'
import { NISAB_SETTING_KEY, RATE_SETTING_KEY } from './zakat.js'

/** Keys of the marketplace and rating settings (W4). */
export const DEAL_THRESHOLD_SETTING_KEY = 'deal_threshold_pct'
export const LABEL_TOLERANCE_SETTING_KEY = 'label_tolerance_pct'
export const RATING_PRIOR_MEAN_SETTING_KEY = 'rating_prior_mean'
export const RATING_PRIOR_WEIGHT_SETTING_KEY = 'rating_prior_weight'
export const LOW_STAR_WEIGHT_SETTING_KEY = 'low_star_weight'

export const PRICE_LOCK_KEY = 'price_lock_minutes'
export const ALERT_Z_KEY = 'alert_z_threshold'
export const ALERT_CAP_KEY = 'alert_daily_cap'

const between = (min: number, max: number) =>
  z.number('value must be a number').min(min, `value must be at least ${min}`).max(max, `value must be at most ${max}`)

// The settings the Admin may change. The rules are the same as where each value is read,
// so a value saved here can never break the Vault, the prices or the zakat screen.
const rules: Record<string, z.ZodType<number>> = {
  [SPREAD_SETTING_KEY]: z.int('value must be a whole number of piasters').min(0, 'value cannot be negative'),
  [PREMIUM_SETTING_KEY]: z.number('value must be a number').min(0, 'value cannot be negative').max(MAX_PREMIUM_PCT, `value must be at most ${MAX_PREMIUM_PCT}`),
  [NISAB_SETTING_KEY]: z.number('value must be a number').positive('value must be more than 0'),
  [RATE_SETTING_KEY]: z.number('value must be a number').positive('value must be more than 0').max(1, 'value is a fraction: 0.025 means 2.5%'),
  [QR_TTL_SETTING_KEY]: z.int('value must be a whole number of minutes').min(MIN_QR_TTL_MINUTES, `value must be at least ${MIN_QR_TTL_MINUTES}`).max(MAX_QR_TTL_MINUTES, `value must be at most ${MAX_QR_TTL_MINUTES}`),
  [DEAL_THRESHOLD_SETTING_KEY]: between(0, 100),
  [LABEL_TOLERANCE_SETTING_KEY]: between(0, 100),
  [RATING_PRIOR_MEAN_SETTING_KEY]: between(1, 5),
  [RATING_PRIOR_WEIGHT_SETTING_KEY]: between(1, 1000), // 0 would break the rating formula
  [LOW_STAR_WEIGHT_SETTING_KEY]: between(1, 10),
  [PRICE_LOCK_KEY]: z.int('value must be a whole number of minutes').min(1, 'value must be at least 1').max(60, 'value must be at most 60'),
  [ALERT_Z_KEY]: between(0.5, 10),
  [ALERT_CAP_KEY]: z.int('value must be a whole number').min(1, 'value must be at least 1').max(20, 'value must be at most 20'),
}

function ruleFor(key: string): z.ZodType<number> {
  const rule = Object.hasOwn(rules, key) ? rules[key] : undefined
  if (!rule) throw new AppError(404, 'not_found', 'Unknown setting')
  return rule
}

function toSetting(key: string, row: SettingRow | null) {
  return { key, value: typeof row?.value === 'number' ? row.value : null, updated_at: row?.updated_at ?? null }
}

export async function getSetting(repo: AdminRepo, key: string) {
  ruleFor(key)
  return toSetting(key, await repo.getSetting(key))
}

export async function saveSetting(repo: AdminRepo, key: string, body: unknown, adminId: string) {
  const { value } = z.object({ value: ruleFor(key) }).parse(body)
  return toSetting(key, await repo.saveSetting(key, value, adminId))
}
