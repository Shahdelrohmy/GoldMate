import { bestRunningOffer } from '../domain/offers.js'
import { z } from 'zod'
import type { ShopRow } from '../db/admin.js'
import type { OffersRepo } from '../db/offers.js'
import type { ShopsRepo } from '../db/shops.js'
import type { Premium } from '../domain/offers.js'
import { effectivePremium, shopGramPrices, type GramPrices } from '../domain/premium.js'
import { AppError } from '../middleware/error.js'
import { requireApprovedShop } from './approvedShop.js'
import { toShop } from './shops.js'

// Shop premium and price board (F-19). Rules: /shops/me/premium and /shops/me/price-board in contracts/openapi.yaml.

export const premiumSchema = z
  .object({
    type: z.enum(['per_piece', 'per_gram', 'percent'], 'type must be per_piece, per_gram or percent'),
    value: z
      .number('value must be a number')
      .min(0, 'value cannot be negative')
      .max(999_999_999_999, 'value is too large') // numeric(14, 2)
      .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'value allows at most 2 decimals'),
  })
  .refine((p) => p.type === 'percent' || Number.isInteger(p.value), 'value must be whole piasters for this type')

/** The part of the latest price that the board needs. getLatestPriceSnapshot returns it (404 price_unavailable). */
export type PriceReader = () => Promise<{ fetched_at: string; gram_price_piasters: GramPrices }>

export function basePremium(shop: ShopRow): Premium | null {
  if (shop.premium_type === null || shop.premium_value === null) return null
  return { type: shop.premium_type, value: shop.premium_value }
}

export async function setPremium(shops: ShopsRepo, userId: string, premium: Premium) {
  await requireApprovedShop(shops, userId)
  const updated = await shops.setPremium(userId, premium)
  // The shop stopped being approved between the two queries.
  if (!updated) throw new AppError(403, 'forbidden', 'Only an approved shop can do this')
  return toShop(updated)
}

export async function getPriceBoard(
  shops: ShopsRepo,
  offers: OffersRepo,
  readPrice: PriceReader,
  userId: string,
  now: Date = new Date(),
) {
  const shop = await requireApprovedShop(shops, userId)
  const base = basePremium(shop)
  if (!base) throw new AppError(409, 'premium_not_set', 'Set your premium to see the price board')

  const price = await readPrice()
  const premium = effectivePremium(base, bestRunningOffer(await offers.list(shop.id), base, now), now) ?? base

  return {
    fetched_at: price.fetched_at,
    premium,
    gram_price_piasters: price.gram_price_piasters,
    shop_gram_price_piasters: shopGramPrices(price.gram_price_piasters, premium),
    is_estimate: true,
  }
}
