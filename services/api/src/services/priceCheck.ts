import { z } from 'zod'
import type { PriceRangesRepo } from '../db/priceRanges.js'
import type { VaultRepo } from '../db/vault.js'
import { computeMakingCharge } from '../domain/calculators.js'
import { gramPrice24Piasters } from '../domain/gold.js'
import { classifyMakingPct, makingPct } from '../domain/priceCheck.js'
import { AppError } from '../middleware/error.js'
import { readPremiumPct } from './marketPremium.js'

// Price Reasonableness Check (F-16). Coins and bars only. Rules: contracts/openapi.yaml (POST /price-check).

const MAX_WEIGHT_G = 9_999_999.999

export const priceCheckSchema = z.object({
  piece_type: z.enum(['coin', 'bar'], { error: 'piece_type must be coin or bar' }),
  karat: z.union([z.literal(24), z.literal(21), z.literal(18)], { error: 'karat must be 24, 21 or 18' }),
  weight_g: z
    .number('weight_g must be a number')
    .min(0.001, 'weight_g must be at least 0.001')
    .max(MAX_WEIGHT_G, 'weight_g is too large')
    .refine((v) => Math.abs(v * 1000 - Math.round(v * 1000)) < 1e-6, 'weight_g allows at most 3 decimals'),
  total_price_piasters: z.int('total_price_piasters must be a whole number').min(0, 'total_price_piasters cannot be negative'),
  making_charge_piasters: z
    .int('making_charge_piasters must be a whole number')
    .min(0, 'making_charge_piasters cannot be negative')
    .nullable()
    .optional(),
})

export type PriceCheckInput = z.infer<typeof priceCheckSchema>

export async function priceCheck(vaultRepo: VaultRepo, rangesRepo: PriceRangesRepo, input: PriceCheckInput) {
  const price = await vaultRepo.latestPrice()

  if (!price) {
    throw new AppError(404, 'price_unavailable', 'No price data available')
  }

  const range = await rangesRepo.find(input.piece_type, input.weight_g)

  if (!range) {
    throw new AppError(404, 'no_range', 'No usual range for this type and weight yet')
  }

  const premiumPct = await readPremiumPct((key) => vaultRepo.setting(key))

  try {
    const gram24 = gramPrice24Piasters(price.ounceUsd, price.usdEgp, premiumPct)
    const piece = computeMakingCharge(
      { weightG: input.weight_g, karat: input.karat, totalPricePiasters: input.total_price_piasters },
      gram24,
    )
    // The making charge sent by the app wins. Without it: total price minus gold value.
    const making = input.making_charge_piasters ?? piece.totalMakingPiasters
    const pct = makingPct(making, piece.goldValuePiasters)

    return {
      status: classifyMakingPct(pct, range.minPct, range.maxPct),
      making_pct: pct,
      range_min_pct: range.minPct,
      range_max_pct: range.maxPct,
    }
  } catch (error) {
    // Numbers the formulas cannot use are the caller's mistake: 400, not 500.
    if (error instanceof RangeError) {
      throw new AppError(400, 'validation_failed', 'The numbers sent cannot be calculated')
    }

    throw error
  }
}
