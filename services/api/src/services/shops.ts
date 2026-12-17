import type { ShopRow } from '../db/admin.js'
import type { EditableShopStatus, ShopFields, ShopsRepo } from '../db/shops.js'
import { AppError } from '../middleware/error.js'
import type { ShopInput, ShopUpdateInput } from './shopsInput.js'

// "My shop" business rules (F-18). HTTP lives in routes/, queries in db/. Rules: /shops in contracts/openapi.yaml.
// Registering never changes the user's role: the role becomes `shop` only when the Admin approves.

/** The Shop schema of the contract. No owner_id: that field is for the Admin only. */
export function toShop(row: ShopRow) {
  const { owner_id: _owner, premium_type, premium_value, ...shop } = row
  const premium = premium_type === null || premium_value === null ? null : { type: premium_type, value: premium_value }
  return { ...shop, premium }
}

function conflict(message: string): AppError {
  return new AppError(409, 'conflict', message)
}

export async function registerShop(repo: ShopsRepo, userId: string, input: ShopInput) {
  if (await repo.findByOwner(userId)) throw conflict('You already have a shop')

  // Two requests at the same moment: the database allows one shop per user, and insert answers null for the second.
  const created = await repo.insert(userId, input)
  if (!created) throw conflict('You already have a shop')

  return toShop(created)
}

export async function getMyShop(repo: ShopsRepo, userId: string) {
  const shop = await repo.findByOwner(userId)
  if (!shop) throw new AppError(404, 'not_found', 'You do not have a shop')
  return toShop(shop)
}

export async function updateMyShop(repo: ShopsRepo, userId: string, input: ShopUpdateInput) {
  const shop = await repo.findByOwner(userId)
  if (!shop) throw new AppError(404, 'not_found', 'You do not have a shop')

  if (shop.status !== 'pending' && shop.status !== 'rejected') {
    throw conflict('Only a pending or rejected shop can be edited')
  }
  const status: EditableShopStatus = shop.status

  // Keep only the fields that were sent.
  const changes = Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)) as Partial<ShopFields>

  // The status is checked again inside the UPDATE: the Admin may have reviewed the shop a moment ago.
  const updated = await repo.updateOwn(userId, status, changes)
  if (!updated) throw conflict('The shop was reviewed in the meantime. Reload it and try again')

  return toShop(updated)
}