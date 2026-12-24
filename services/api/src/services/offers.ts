import { z } from 'zod'
import type { ShopRow } from '../db/admin.js'
import type { OfferRow, OffersRepo } from '../db/offers.js'
import type { ShopsRepo } from '../db/shops.js'
import { isOfferRunning, type Premium } from '../domain/offers.js'
import { AppError } from '../middleware/error.js'
import { requireApprovedShop } from './approvedShop.js'
import { shopImagePath } from './imagePath.js'

// Offers of a shop (several at once). Rules: /shops/me/offers in contracts/openapi.yaml.

/** A shop keeps at most this many offers (running and finished). It ends the old ones to start more. */
export const MAX_OFFERS = 20

export const offerSchema = z.object({
  title: z.string('title is required').trim().min(1, 'title is required').max(120, 'title is too long'),
  premium_value: z
    .number('premium_value must be a number')
    .min(0, 'premium_value cannot be negative')
    .max(999_999_999_999, 'premium_value is too large') // numeric(14, 2)
    .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'premium_value allows at most 2 decimals'),
  ends_at: z.iso.datetime({ offset: true, error: 'ends_at must be a date and time' }),
  image_path: z.string('image_path must be text').trim().min(1).max(200).nullable().optional(),
})

export type OfferInput = z.infer<typeof offerSchema>

function basePremium(shop: ShopRow): Premium | null {
  if (shop.premium_type === null || shop.premium_value === null) return null
  return { type: shop.premium_type, value: shop.premium_value }
}

/** The ShopOffer schema of the contract. */
export function toOffer({ image_path: _path, ...row }: OfferRow, base: Premium | null, now: Date) {
  return { ...row, active: isOfferRunning(row, base, now) }
}

export async function listOffers(shops: ShopsRepo, offers: OffersRepo, userId: string, now: Date = new Date()) {
  const shop = await requireApprovedShop(shops, userId)
  const base = basePremium(shop)
  return (await offers.list(shop.id)).map((row) => toOffer(row, base, now))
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
  const imagePath = shopImagePath(userId, input.image_path)

  const current = await offers.list(shop.id)
  // Finished offers (or offers that are no longer lower) are cleaned up first, so the limit counts live ones.
  let kept = current.length
  for (const old of current) {
    if (kept < MAX_OFFERS) break
    if (!isOfferRunning(old, base, now) && (await offers.remove(shop.id, old.id))) kept -= 1
  }
  if (kept >= MAX_OFFERS) throw new AppError(409, 'conflict', `You can have at most ${MAX_OFFERS} offers. End one first`)

  const created = await offers.insert(shop.id, {
    title: input.title,
    premium_type: base.type,
    premium_value: input.premium_value,
    starts_at: now.toISOString(),
    ends_at: new Date(input.ends_at).toISOString(),
    image_path: imagePath ?? null,
  })
  return toOffer(created, base, now)
}

export async function endOffer(shops: ShopsRepo, offers: OffersRepo, userId: string, offerId: string): Promise<void> {
  const shop = await requireApprovedShop(shops, userId)
  const removed = z.guid().safeParse(offerId).success && (await offers.remove(shop.id, offerId))
  if (!removed) throw new AppError(404, 'not_found', 'Offer not found')
}
