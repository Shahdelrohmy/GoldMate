import { z } from 'zod'
import type { ShopRow } from '../db/admin.js'
import type { OfferRow, OffersRepo } from '../db/offers.js'
import type { ShopsRepo } from '../db/shops.js'
import { isOfferRunning, type Premium } from '../domain/offers.js'
import { AppError } from '../middleware/error.js'
import { requireApprovedShop } from './approvedShop.js'

// Temporary offers of a shop. Rules: /shops/me/offers in contracts/openapi.yaml.

export const offerSchema = z.object({
  title: z.string('title is required').trim().min(1, 'title is required').max(120, 'title is too long'),
  premium_value: z
    .number('premium_value must be a number')
    .min(0, 'premium_value cannot be negative')
    .max(999_999_999_999, 'premium_value is too large') // numeric(14, 2)
    .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'premium_value allows at most 2 decimals'),
  ends_at: z.iso.datetime({ offset: true, error: 'ends_at must be a date and time' }),
})

export type OfferInput = z.infer<typeof offerSchema>

function basePremium(shop: ShopRow): Premium | null {
  if (shop.premium_type === null || shop.premium_value === null) return null
  return { type: shop.premium_type, value: shop.premium_value }
}

/** The ShopOffer schema of the contract. */
function toOffer(row: OfferRow, base: Premium | null, now: Date) {
  return { ...row, active: isOfferRunning(row, base, now) }
}

export async function listOffers(shops: ShopsRepo, offers: OffersRepo, userId: string, now: Date = new Date()) {
  const shop = await requireApprovedShop(shops, userId)
  const offer = await offers.find(shop.id)
  return offer ? [toOffer(offer, basePremium(shop), now)] : []
}

export async function startOffer(
  shops: ShopsRepo,
  offers: OffersRepo,
  userId: string,
  input: OfferInput,
  now: Date = new Date(),
) {
  const shop = await requireApprovedShop(shops, userId)
  const base = basePremium(shop)

  if (!base) throw new AppError(409, 'premium_not_set', 'Set your premium before starting an offer')
  if (input.premium_value >= base.value) {
    throw new AppError(400, 'validation_failed', 'The offer premium_value must be lower than your premium')
  }
  if (Date.parse(input.ends_at) <= now.getTime()) {
    throw new AppError(400, 'validation_failed', 'ends_at must be in the future')
  }

  const running = new AppError(409, 'conflict', 'You already have a running offer. End it first')
  const current = await offers.find(shop.id)
  if (current) {
    if (isOfferRunning(current, base, now)) throw running
    await offers.remove(shop.id, current.id) // finished or no longer lower: replaced
  }

  const created = await offers.insert(shop.id, {
    title: input.title,
    premium_type: base.type,
    premium_value: input.premium_value,
    starts_at: now.toISOString(),
    ends_at: new Date(input.ends_at).toISOString(),
  })
  // Two requests at the same moment: the database allows one offer per shop.
  if (!created) throw running

  return toOffer(created, base, now)
}

export async function endOffer(shops: ShopsRepo, offers: OffersRepo, userId: string, offerId: string): Promise<void> {
  const shop = await requireApprovedShop(shops, userId)
  const removed = z.guid().safeParse(offerId).success && (await offers.remove(shop.id, offerId))
  if (!removed) throw new AppError(404, 'not_found', 'Offer not found')
}
