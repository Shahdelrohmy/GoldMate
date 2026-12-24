import { z } from 'zod'
import type { AdminRepo } from '../db/admin.js'
import type { AdminModerationRepo } from '../db/adminModeration.js'
import { AppError } from '../middleware/error.js'
import { getShop } from './adminShops.js'

// Admin moderation: suspend / reinstate a shop, read-only lists of users, invoices and reviews, delete an abusive review.
// Rules: contracts/openapi.yaml (/admin/...).

export const suspendSchema = z.object({
  reason: z.string('reason is required').trim().min(1, 'reason is required').max(500, 'reason is too long'),
})

export const listQuery = z.object({
  limit: z
    .string()
    .regex(/^\d+$/, 'limit must be a whole number')
    .transform(Number)
    .refine((n) => n >= 1 && n <= 500, 'limit must be between 1 and 500')
    .default(200),
})

async function ensureShop(shops: AdminRepo, id: string): Promise<void> {
  if (!(await shops.findShop(id))) throw new AppError(404, 'not_found', 'Shop not found')
}

export async function suspendShop(shops: AdminRepo, repo: AdminModerationRepo, id: string, reason: string) {
  await ensureShop(shops, id)
  if (!(await repo.suspendShop(id, reason))) throw new AppError(409, 'conflict', 'Only an approved shop can be suspended')
  return getShop(shops, id)
}

export async function reinstateShop(shops: AdminRepo, repo: AdminModerationRepo, id: string) {
  await ensureShop(shops, id)
  if (!(await repo.reinstateShop(id))) throw new AppError(409, 'conflict', 'Only a suspended shop can be reinstated')
  return getShop(shops, id)
}

export const listUsers = (repo: AdminModerationRepo, limit: number) => repo.listUsers(limit)

export async function listInvoices(repo: AdminModerationRepo, limit: number, now: Date) {
  const rows = await repo.listInvoices(limit)
  return rows.map(({ expires_at, used_at, ...row }) => ({
    ...row,
    used_at,
    status: used_at ? ('redeemed' as const) : new Date(expires_at) > now ? ('pending' as const) : ('expired' as const),
  }))
}

export const listReviews = (repo: AdminModerationRepo, limit: number) => repo.listReviews(limit)

export async function deleteReview(repo: AdminModerationRepo, id: string): Promise<void> {
  if (!(await repo.deleteReview(id))) throw new AppError(404, 'not_found', 'Review not found')
}
