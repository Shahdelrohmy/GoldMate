import { randomBytes } from 'node:crypto'
import { z } from 'zod'
import type { OrderRow, OrdersRepo } from '../db/orders.js'
import { lockExpiresAt, MAX_LOCK_MINUTES, MIN_LOCK_MINUTES, shownStatus, SHOP_STEPS } from '../domain/orders.js'
import { AppError } from '../middleware/error.js'
import { getProduct, type MarketplaceDeps } from './marketplace.js'

// Online orders with a sandbox payment (F-22). Pickup from the shop only. NO real money moves: the sandbox gateway
// only decides success or "declined". The price is computed ONCE here (Price Lock) and read back from the order after that.

export const PRICE_LOCK_SETTING_KEY = 'price_lock_minutes'

export type OrdersDeps = { orders: OrdersRepo; market: MarketplaceDeps; onChange?: (order: OrderRow) => Promise<void> }

const productId = z.guid('product_id must be a valid id')

export const createOrderSchema = z.object({ product_id: productId })
export const paySchema = z.object({ simulate: z.enum(['success', 'declined'], 'simulate must be success or declined').default('success') })
export const guestOrderSchema = z.object({
  product_id: productId,
  name: z.string('name is required').trim().min(1, 'name is required').max(80, 'name is too long'),
  phone: z.string('phone is required').trim().regex(/^\+?[0-9 ]{6,20}$/, 'phone must be 6 to 20 digits'),
  simulate: z.enum(['success', 'declined'], 'simulate must be success or declined').default('success'),
})

async function lockMinutes(orders: OrdersRepo): Promise<number> {
  const value = await orders.setting(PRICE_LOCK_SETTING_KEY)
  if (typeof value !== 'number' || !Number.isInteger(value) || value < MIN_LOCK_MINUTES || value > MAX_LOCK_MINUTES) {
    console.error(`app_settings.${PRICE_LOCK_SETTING_KEY} must be a whole number from ${MIN_LOCK_MINUTES} to ${MAX_LOCK_MINUTES}`)
    throw new AppError(500, 'internal_error', 'Something went wrong')
  }
  return value
}

/** What the customer or the shop sees. A guest's name and phone go to the shop only. */
export function toOrder(row: OrderRow, now: Date, audience: 'customer' | 'shop') {
  return {
    id: row.id,
    shop: { id: row.tenant_id, name: row.shop_name },
    product_name: row.product_name,
    piece_type: row.piece_type,
    karat: row.karat,
    weight_g: row.weight_g,
    price_piasters: row.price_piasters,
    status: shownStatus(row.status, row.lock_expires_at, now),
    lock_expires_at: row.lock_expires_at,
    paid_at: row.paid_at,
    created_at: row.created_at,
    ...(audience === 'shop'
      ? { customer: row.user_id ? { type: 'app' as const, name: null, phone: null } : { type: 'guest' as const, name: row.guest_name, phone: row.guest_phone } }
      : {}),
  }
}

/** Looks the product up through the Marketplace, so the price and the "approved shop" rule are exactly what the customer saw. */
async function newOrder(deps: OrdersDeps, product: string, who: { user_id: string | null; guest_name: string | null; guest_phone: string | null }, now: Date, onlyShop?: string) {
  const found = await getProduct(deps.market, product, now)
  // A page of one shop never orders from another shop.
  if (onlyShop && found.shop.id !== onlyShop) throw new AppError(404, 'not_found', 'Product not found')
  if (found.price_piasters === null) throw new AppError(409, 'price_not_available', 'This product has no price right now')
  const minutes = await lockMinutes(deps.orders)
  return deps.orders.insert({
    tenant_id: found.shop.id,
    ...who,
    product_id: found.id,
    product_name: found.name,
    piece_type: found.piece_type,
    karat: found.karat,
    weight_g: found.weight_g,
    price_piasters: found.price_piasters,
    lock_expires_at: lockExpiresAt(now, minutes).toISOString(),
  })
}

export async function createOrder(deps: OrdersDeps, userId: string, input: z.infer<typeof createOrderSchema>, now: Date = new Date()) {
  const order = await newOrder(deps, input.product_id, { user_id: userId, guest_name: null, guest_phone: null }, now)
  return toOrder(order, now, 'customer')
}

const sandboxRef = () => `SBX-${randomBytes(6).toString('hex').toUpperCase()}`

/** The sandbox gateway. "declined" is the test card that always fails: the order stays awaiting payment. */
async function charge(orders: OrdersRepo, orderId: string, simulate: 'success' | 'declined'): Promise<void> {
  if (simulate === 'declined') throw new AppError(402, 'payment_declined', 'The test card was declined. Try again.')
  const result = await orders.pay(orderId, sandboxRef())
  if (result === 'expired') throw new AppError(410, 'gone', 'The price lock ended. Order again to get the current price.')
  if (result === 'not_found') throw new AppError(404, 'not_found', 'Order not found')
  if (result === 'not_payable') throw new AppError(409, 'conflict', 'This order cannot be paid')
}

export async function payOrder(deps: OrdersDeps, userId: string, id: string, input: z.infer<typeof paySchema>, now: Date = new Date()) {
  const order = z.guid().safeParse(id).success ? await deps.orders.find(id) : null
  if (!order || order.user_id !== userId) throw new AppError(404, 'not_found', 'Order not found')
  await charge(deps.orders, order.id, input.simulate)
  const paid = (await deps.orders.find(order.id)) ?? order
  await deps.onChange?.(paid)
  return toOrder(paid, now, 'customer')
}

export async function cancelOrder(deps: OrdersDeps, userId: string, id: string, now: Date = new Date()) {
  const order = z.guid().safeParse(id).success ? await deps.orders.find(id) : null
  if (!order || order.user_id !== userId) throw new AppError(404, 'not_found', 'Order not found')
  if (!(await deps.orders.cancelOwn(userId, order.id))) throw new AppError(409, 'conflict', 'Only an order awaiting payment can be cancelled')
  return toOrder((await deps.orders.find(order.id)) ?? order, now, 'customer')
}

export async function listMyOrders(deps: OrdersDeps, userId: string, now: Date = new Date()) {
  return (await deps.orders.listByUser(userId)).map((o) => toOrder(o, now, 'customer'))
}

/** A website visitor orders and pays in one step (no account, so no Vault record). */
export async function guestOrder(deps: OrdersDeps, shopId: string, input: z.infer<typeof guestOrderSchema>, now: Date = new Date()) {
  // A declined test card creates nothing: no order is left waiting for a visitor who cannot come back to it.
  if (input.simulate === 'declined') throw new AppError(402, 'payment_declined', 'The test card was declined. Try again.')
  const created = await newOrder(deps, input.product_id, { user_id: null, guest_name: input.name, guest_phone: input.phone }, now, shopId)
  await charge(deps.orders, created.id, input.simulate)
  const paid = (await deps.orders.find(created.id)) ?? created
  await deps.onChange?.(paid)
  return toOrder(paid, now, 'customer')
}

export async function listShopOrders(deps: OrdersDeps, shopId: string, now: Date = new Date()) {
  return (await deps.orders.listByShop(shopId)).map((o) => toOrder(o, now, 'shop'))
}

export async function advanceOrder(deps: OrdersDeps, shopId: string, id: string, to: 'ready' | 'completed', now: Date = new Date()) {
  const order = z.guid().safeParse(id).success ? await deps.orders.find(id) : null
  if (!order || order.tenant_id !== shopId) throw new AppError(404, 'not_found', 'Order not found')
  if (!(await deps.orders.advance(shopId, order.id, SHOP_STEPS[to], to))) {
    throw new AppError(409, 'conflict', to === 'ready' ? 'Only a paid order can be marked ready' : 'Only a ready order can be completed')
  }
  const updated = (await deps.orders.find(order.id)) ?? order
  await deps.onChange?.(updated)
  return toOrder(updated, now, 'shop')
}
