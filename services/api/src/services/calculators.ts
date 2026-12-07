import { z } from 'zod'
import type { VaultRepo } from '../db/vault.js'
import { computeBreakEven, computeBuySell, computeMakingCharge } from '../domain/calculators.js'
import { gramPrice24Piasters } from '../domain/gold.js'
import { AppError } from '../middleware/error.js'
import type { BreakEvenInput, BuySellInput, MakingChargeInput } from './calculatorsInput.js'
import { readPremiumPct } from './marketPremium.js'
import { SPREAD_SETTING_KEY } from './vault.js'

// The latest 24K gram price. 404 when there is no price yet.
async function latestGram24(repo: VaultRepo): Promise<number> {
  const price = await repo.latestPrice()

  if (!price) {
    throw new AppError(404, 'price_unavailable', 'No price data available')
  }

  return gramPrice24Piasters(price.ounceUsd, price.usdEgp, await readPremiumPct((key) => repo.setting(key)))
}

// The Spread is read from app_settings on every request, so it is always the latest Admin value.
// Never guess a Spread: without it the selling numbers would be wrong.
async function currentSpread(repo: VaultRepo): Promise<number> {
  const spread = z.int().min(0).safeParse(await repo.setting(SPREAD_SETTING_KEY))

  if (!spread.success) {
    console.error(`app_settings.${SPREAD_SETTING_KEY} is missing or not a whole number of piasters`)
    throw new AppError(500, 'internal_error', 'Something went wrong')
  }

  return spread.data
}

// Numbers too large (or not usable) for the formulas are the caller's mistake: 400, not 500.
function calculate<T>(run: () => T): T {
  try {
    return run()
  } catch (error) {
    if (error instanceof RangeError) {
      throw new AppError(400, 'validation_failed', 'The numbers sent cannot be calculated')
    }

    throw error
  }
}

export async function buySell(repo: VaultRepo, input: BuySellInput) {
  const gram24 = await latestGram24(repo)
  const spread = await currentSpread(repo)

  const result = calculate(() =>
    computeBuySell(
      { weightG: input.weight_g, karat: input.karat, makingChargePiasters: input.making_charge_piasters ?? null },
      gram24,
      spread,
    ),
  )

  return {
    pure_weight_g: result.pureWeightG,
    gram_price_piasters: result.gramPricePiasters,
    gold_value_piasters: result.goldValuePiasters,
    making_charge_piasters: result.makingChargePiasters,
    buy_total_piasters: result.buyTotalPiasters,
    sell_total_piasters: result.sellTotalPiasters,
    spread_piasters_per_gram: result.spreadPiastersPerGram,
    is_estimate: true,
  }
}

export async function breakEven(repo: VaultRepo, input: BreakEvenInput) {
  const gram24 = await latestGram24(repo)
  const spread = await currentSpread(repo)

  const result = calculate(() =>
    computeBreakEven(
      { weightG: input.weight_g, karat: input.karat, purchasePricePiasters: input.purchase_price_piasters },
      gram24,
      spread,
    ),
  )

  return {
    pure_weight_g: result.pureWeightG,
    spread_piasters_per_gram: result.spreadPiastersPerGram,
    break_even_gram24_piasters: result.breakEvenGram24Piasters,
    current_gram24_piasters: result.currentGram24Piasters,
    difference_piasters: result.differencePiasters,
    is_estimate: true,
  }
}

// The making charge needs the price but not the Spread.
export async function makingCharge(repo: VaultRepo, input: MakingChargeInput) {
  const gram24 = await latestGram24(repo)

  const result = calculate(() =>
    computeMakingCharge(
      { weightG: input.weight_g, karat: input.karat, totalPricePiasters: input.total_price_piasters },
      gram24,
    ),
  )

  return {
    gold_value_piasters: result.goldValuePiasters,
    total_making_piasters: result.totalMakingPiasters,
    making_per_gram_piasters: result.makingPerGramPiasters,
    is_estimate: true,
  }
}