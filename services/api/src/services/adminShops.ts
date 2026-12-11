import { z } from 'zod'
import type { AdminRepo, ShopRow, ShopStatus } from '../db/admin.js'
import { AppError } from '../middleware/error.js'

// Admin review of shops (F-18). Rules: contracts/openapi.yaml (/admin/shops).

/** How long the Admin's link to a license image stays valid. */
export const LICENSE_URL_SECONDS = 300

export const listShopsSchema = z.object({
  status: z.enum(['pending', 'approved', 'rejected', 'suspended'], { error: 'status is not valid' }).optional(),
})

export const rejectShopSchema = z.object({
  reason: z.string('reason is required').trim().min(1, 'reason is required').max(500, 'reason is too long'),
})

function toShop({ premium_type, premium_value, ...shop }: ShopRow) {
  const premium = premium_type === null || premium_value === null ? null : { type: premium_type, value: premium_value }
  return { ...shop, premium }
}

async function findShop(repo: AdminRepo, id: string): Promise<ShopRow> {
  const shop = await repo.findShop(id)
  if (!shop) throw new AppError(404, 'not_found', 'Shop not found')
  return shop
}

export async function listShops(repo: AdminRepo, status?: ShopStatus) {
  return (await repo.listShops(status)).map(toShop)
}

export async function getShop(repo: AdminRepo, id: string) {
  const shop = await findShop(repo, id)
  // Never sign a path outside the owner's own folder: it could be another user's file.
  const ownFile = shop.license_path.startsWith(`${shop.owner_id}/`) && !shop.license_path.includes('..')
  const licenseUrl = ownFile ? await repo.licenseUrl(shop.license_path, LICENSE_URL_SECONDS) : null
  return { ...toShop(shop), license_url: licenseUrl }
}

/** Runs approve or reject. Both are allowed for a pending shop only. */
async function review(repo: AdminRepo, id: string, run: () => Promise<boolean>) {
  await findShop(repo, id)
  if (!(await run())) throw new AppError(409, 'conflict', 'Only a pending shop can be reviewed')
  return toShop(await findShop(repo, id))
}

export function approveShop(repo: AdminRepo, id: string) {
  return review(repo, id, () => repo.approveShop(id))
}

export function rejectShop(repo: AdminRepo, id: string, reason: string) {
  return review(repo, id, () => repo.rejectShop(id, reason))
}
