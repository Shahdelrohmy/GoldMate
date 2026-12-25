import type { OrderStatus } from '../db/orders.js'

// Order rules (F-22). Pure: no database, no clock.

export const MIN_LOCK_MINUTES = 1
export const MAX_LOCK_MINUTES = 60

export const lockExpiresAt = (now: Date, minutes: number): Date => new Date(now.getTime() + minutes * 60_000)

/** What the app shows: an unpaid order whose Price Lock ended is "expired" (nothing in the database changes). */
export type OrderStatusShown = OrderStatus | 'expired'
export function shownStatus(status: OrderStatus, lockExpiresAtIso: string, now: Date): OrderStatusShown {
  return status === 'awaiting_payment' && new Date(lockExpiresAtIso) <= now ? 'expired' : status
}

/** The steps a shop can take after payment: paid -> ready (prepared) -> completed (picked up). Nothing else. */
export const SHOP_STEPS: Record<'ready' | 'completed', OrderStatus> = { ready: 'paid', completed: 'ready' }
