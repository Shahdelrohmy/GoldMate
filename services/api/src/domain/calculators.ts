import { gramPricePiasters, isKarat, type Karat } from './gold.js'

// The three calculators (F-15). Pure functions: no database, no HTTP.
// Money = integer piasters. The Spread is a FIXED amount per gram of 24K gold, in piasters.
// Same rules as computeVaultSummary (F-13): weights as integer milligrams and one Math.round
// at the end of each formula, so one piece gives the same numbers here and in the Vault.

export type PieceInput = {
  weightG: number
  karat: Karat
}

function toMilligrams(piece: PieceInput): { mg: number; pureMg: number } {
  if (!Number.isFinite(piece.weightG)) {
    throw new RangeError('weightG must be finite')
  }

  if (!isKarat(piece.karat)) {
    throw new RangeError('karat must be 24, 21, or 18')
  }

  const mg = Math.round(piece.weightG * 1000)

  if (!Number.isSafeInteger(mg) || mg <= 0) {
    throw new RangeError('weightG must be at least 0.001 gram')
  }

  return { mg, pureMg: (mg * piece.karat) / 24 }
}

function assertGram24(gram24Piasters: number): void {
  if (!Number.isFinite(gram24Piasters) || gram24Piasters <= 0) {
    throw new RangeError('gram24Piasters must be positive')
  }
}

function assertMoney(value: number, name: string): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative safe integer`)
  }
}

function assertSafe(value: number, name: string): number {
  if (!Number.isSafeInteger(value)) {
    throw new RangeError(`${name} is outside the safe integer range`)
  }

  return value
}

/**
 * What was paid above the gold value, never negative.
 * Shared with the Price Reasonableness Check (F-16), so the formula lives in one place.
 */
export function makingChargePiasters(totalPricePiasters: number, goldValuePiasters: number): number {
  return Math.max(totalPricePiasters - goldValuePiasters, 0)
}

// ---------- Buy / Sell ----------

export type BuySellResult = {
  pureWeightG: number
  /** Market price per gram of the chosen karat, before the Spread. */
  gramPricePiasters: number
  goldValuePiasters: number
  makingChargePiasters: number
  /** Gold value + making charge. */
  buyTotalPiasters: number
  /** pure weight x (24K gram price - Spread), never below 0. The making charge is not paid back. */
  sellTotalPiasters: number
  spreadPiastersPerGram: number
}

export function computeBuySell(
  piece: PieceInput & { makingChargePiasters: number | null },
  gram24Piasters: number,
  spreadPiastersPerGram: number,
): BuySellResult {
  assertGram24(gram24Piasters)
  assertMoney(spreadPiastersPerGram, 'spreadPiastersPerGram')

  const making = piece.makingChargePiasters ?? 0
  assertMoney(making, 'makingChargePiasters')

  const { pureMg } = toMilligrams(piece)

  const goldValue = assertSafe(Math.round((pureMg * gram24Piasters) / 1000), 'goldValue')
  const sellTotal = Math.max(0, Math.round((pureMg * (gram24Piasters - spreadPiastersPerGram)) / 1000))

  return {
    pureWeightG: Math.round(pureMg) / 1000,
    gramPricePiasters: gramPricePiasters(gram24Piasters, piece.karat),
    goldValuePiasters: goldValue,
    makingChargePiasters: making,
    buyTotalPiasters: assertSafe(goldValue + making, 'buyTotal'),
    sellTotalPiasters: assertSafe(sellTotal, 'sellTotal'),
    spreadPiastersPerGram,
  }
}

// ---------- Break-even ----------

export type BreakEvenResult = {
  pureWeightG: number
  spreadPiastersPerGram: number
  /** The 24K gram price at which selling (after the Spread) returns the purchase price. */
  breakEvenGram24Piasters: number
  currentGram24Piasters: number
  /** Break-even minus current. Positive = the price still has to rise. */
  differencePiasters: number
}

export function computeBreakEven(
  piece: PieceInput & { purchasePricePiasters: number },
  gram24Piasters: number,
  spreadPiastersPerGram: number,
): BreakEvenResult {
  assertGram24(gram24Piasters)
  assertMoney(spreadPiastersPerGram, 'spreadPiastersPerGram')
  assertMoney(piece.purchasePricePiasters, 'purchasePricePiasters')

  const { pureMg } = toMilligrams(piece)

  // break-even = purchase price / pure weight + Spread (same formula as the Vault, F-13 number 8).
  const breakEven = assertSafe(
    Math.round((piece.purchasePricePiasters * 1000) / pureMg + spreadPiastersPerGram),
    'breakEven',
  )

  return {
    pureWeightG: Math.round(pureMg) / 1000,
    spreadPiastersPerGram,
    breakEvenGram24Piasters: breakEven,
    currentGram24Piasters: gram24Piasters,
    differencePiasters: breakEven - gram24Piasters,
  }
}

// ---------- Making charge ----------

export type MakingChargeResult = {
  goldValuePiasters: number
  totalMakingPiasters: number
  /** Per gram of the weight that was entered (not the pure weight). */
  makingPerGramPiasters: number
}

export function computeMakingCharge(
  piece: PieceInput & { totalPricePiasters: number },
  gram24Piasters: number,
): MakingChargeResult {
  assertGram24(gram24Piasters)
  assertMoney(piece.totalPricePiasters, 'totalPricePiasters')

  const { mg, pureMg } = toMilligrams(piece)

  const goldValue = assertSafe(Math.round((pureMg * gram24Piasters) / 1000), 'goldValue')
  const totalMaking = makingChargePiasters(piece.totalPricePiasters, goldValue)

  return {
    goldValuePiasters: goldValue,
    totalMakingPiasters: totalMaking,
    makingPerGramPiasters: assertSafe(Math.round((totalMaking * 1000) / mg), 'makingPerGram'),
  }
}