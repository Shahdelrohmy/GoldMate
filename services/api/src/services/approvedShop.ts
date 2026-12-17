import type { ShopRow } from '../db/admin.js'
import type { ShopsRepo } from '../db/shops.js'
import { AppError } from '../middleware/error.js'

/** The caller's shop, only while it is approved. Use it after requireRole('shop'). */
export async function requireApprovedShop(shops: ShopsRepo, userId: string): Promise<ShopRow> {
  const shop = await shops.findByOwner(userId)
  // A suspended shop keeps the role `shop`, so the status must be checked too.
  if (!shop || shop.status !== 'approved') throw new AppError(403, 'forbidden', 'Only an approved shop can do this')
  return shop
}
