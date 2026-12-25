import { z } from 'zod'
import type { NotificationKind, NotificationsRepo } from '../db/notifications.js'
import { decide, detectPriceAnomaly, impactPiasters } from '../domain/alerts.js'
import { gramPrice24Piasters, pureWeightG } from '../domain/gold.js'
import { AppError } from '../middleware/error.js'

// Smart notifications (AI-02). The Backend finds the anomaly and does the maths; the mobile app writes the sentence
// from the numbers. Nothing here predicts a price or tells anyone to buy or sell.

export const Z_SETTING_KEY = 'alert_z_threshold'
export const CAP_SETTING_KEY = 'alert_daily_cap'
const DAY_MS = 24 * 60 * 60 * 1000
const WINDOW_DAYS = 30
const LIST_LIMIT = 50

export const readSchema = z.object({ id: z.guid('id must be a valid id').optional() })

async function numberSetting(repo: NotificationsRepo, key: string, integer: boolean): Promise<number> {
  const value = await repo.setting(key)
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0 || (integer && !Number.isInteger(value))) {
    console.error(`app_settings.${key} is missing or not valid`)
    throw new AppError(500, 'internal_error', 'Something went wrong')
  }
  return value
}

/** Last price of each UTC day (one step per day, so the Z-score compares days with days). */
function dailyGram24(points: { at: string; ounceUsd: number; usdEgp: number }[]) {
  const byDay = new Map<string, { at: string; gram: number }>()
  for (const p of points) byDay.set(p.at.slice(0, 10), { at: p.at, gram: gramPrice24Piasters(p.ounceUsd, p.usdEgp) })
  return [...byDay.values()]
}

/**
 * Looks for an unusual price move and, only for users who hold gold in the Vault, stores ONE alert per price
 * update. Called when the user opens the inbox, so no background job is needed.
 */
export async function checkPriceAlert(repo: NotificationsRepo, userId: string, now: Date): Promise<void> {
  const [z, cap] = await Promise.all([numberSetting(repo, Z_SETTING_KEY, false), numberSetting(repo, CAP_SETTING_KEY, true)])
  const days = dailyGram24(await repo.prices(new Date(now.getTime() - WINDOW_DAYS * DAY_MS).toISOString()))
  const alert = detectPriceAnomaly(days.map((d) => d.gram), z)
  const latest = days[days.length - 1]
  const previous = days[days.length - 2]
  if (!alert || !latest || !previous) return

  const holdings = await repo.holdings(userId)
  if (holdings.length === 0) return
  const pureGrams = holdings.reduce((sum, h) => sum + pureWeightG(h.weight_g, h.karat), 0)

  const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString()
  const sentToday = await repo.countSince(userId, ['price_spike', 'price_drop'], startOfToday)
  if (decide(sentToday, cap) === 'ignore') return

  await repo.insert(
    userId,
    alert.kind,
    {
      change_pct: alert.change_pct,
      z: alert.z,
      gram_24k_piasters: latest.gram,
      impact_piasters: impactPiasters(pureGrams, previous.gram, latest.gram),
      pure_grams: Math.round(pureGrams * 1000) / 1000,
    },
    `price:${latest.at}`,
  )
}

export async function listNotifications(repo: NotificationsRepo, userId: string, now: Date = new Date()) {
  await checkPriceAlert(repo, userId, now)
  const rows = await repo.list(userId, LIST_LIMIT)
  return {
    unread_count: rows.filter((r) => r.read_at === null).length,
    items: rows.map((r) => ({ id: r.id, kind: r.kind, data: r.data, created_at: r.created_at, read: r.read_at !== null })),
  }
}

export async function markRead(repo: NotificationsRepo, userId: string, id: string | undefined, now: Date = new Date()) {
  await repo.markRead(userId, id ?? null, now.toISOString())
  return { ok: true }
}

/** Used by other features (order status changes). A repeated event with the same key is ignored. */
export async function notify(repo: NotificationsRepo, userId: string, kind: NotificationKind, data: Record<string, unknown>, dedupeKey: string) {
  await repo.insert(userId, kind, data, dedupeKey)
}
