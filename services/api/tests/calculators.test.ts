import { describe, expect, it } from 'vitest'
import {
  computeBreakEven,
  computeBuySell,
  computeMakingCharge,
  makingChargePiasters,
} from '../src/domain/calculators.js'
import { computeVaultSummary } from '../src/domain/vault.js'

// Gold 3650 USD per ounce x 54.693 EGP per USD = 641823 piasters per gram of 24K.
const GRAM24 = 641823
const SPREAD = 3000

describe('computeBuySell', () => {
  it('8 g of 21K with a 500 EGP making charge', () => {
    expect(
      computeBuySell({ weightG: 8, karat: 21, makingChargePiasters: 50000 }, GRAM24, SPREAD),
    ).toEqual({
      pureWeightG: 7,
      gramPricePiasters: 561595,
      goldValuePiasters: 4492761,
      makingChargePiasters: 50000,
      buyTotalPiasters: 4542761,
      sellTotalPiasters: 4471761,
      spreadPiastersPerGram: 3000,
    })
  })

  it('no making charge (null) is the same as 0', () => {
    const result = computeBuySell({ weightG: 10, karat: 24, makingChargePiasters: null }, GRAM24, SPREAD)

    expect(result.makingChargePiasters).toBe(0)
    expect(result.goldValuePiasters).toBe(6418230)
    expect(result.buyTotalPiasters).toBe(6418230)
    expect(result.sellTotalPiasters).toBe(6388230)
  })

  it('works with 3 decimals of weight', () => {
    const result = computeBuySell({ weightG: 1.5, karat: 18, makingChargePiasters: null }, GRAM24, SPREAD)

    expect(result.pureWeightG).toBe(1.125)
    expect(result.gramPricePiasters).toBe(481367)
    expect(result.goldValuePiasters).toBe(722051)
    expect(result.sellTotalPiasters).toBe(718676)
  })

  it('the making charge is not paid back when selling', () => {
    const without = computeBuySell({ weightG: 8, karat: 21, makingChargePiasters: null }, GRAM24, SPREAD)
    const withMaking = computeBuySell({ weightG: 8, karat: 21, makingChargePiasters: 99999 }, GRAM24, SPREAD)

    expect(withMaking.sellTotalPiasters).toBe(without.sellTotalPiasters)
    expect(withMaking.buyTotalPiasters).toBe(without.buyTotalPiasters + 99999)
  })

  it('a Spread of 0 sells at the market value', () => {
    const result = computeBuySell({ weightG: 10, karat: 24, makingChargePiasters: null }, GRAM24, 0)

    expect(result.sellTotalPiasters).toBe(result.goldValuePiasters)
  })

  it('selling is never below 0, even when the Spread is bigger than the price', () => {
    const bigger = computeBuySell({ weightG: 10, karat: 24, makingChargePiasters: null }, GRAM24, GRAM24 + 1000)
    const equal = computeBuySell({ weightG: 10, karat: 24, makingChargePiasters: null }, GRAM24, GRAM24)

    expect(bigger.sellTotalPiasters).toBe(0)
    expect(equal.sellTotalPiasters).toBe(0)
  })

  it('gives the same numbers as the Vault for one piece', () => {
    const calculator = computeBuySell({ weightG: 8, karat: 21, makingChargePiasters: 50000 }, GRAM24, SPREAD)
    const vault = computeVaultSummary([{ weightG: 8, karat: 21, pricePiasters: 4542761 }], GRAM24, SPREAD)

    expect(calculator.pureWeightG).toBe(vault.pureWeightG)
    expect(calculator.goldValuePiasters).toBe(vault.currentValuePiasters)
    expect(calculator.sellTotalPiasters).toBe(vault.sellingValuePiasters)
  })

  it.each([
    ['weight 0', { weightG: 0, karat: 21 as const, makingChargePiasters: null }],
    ['weight negative', { weightG: -1, karat: 21 as const, makingChargePiasters: null }],
    ['weight smaller than 1 mg', { weightG: 0.0004, karat: 21 as const, makingChargePiasters: null }],
    ['weight NaN', { weightG: Number.NaN, karat: 21 as const, makingChargePiasters: null }],
    ['karat 22', { weightG: 5, karat: 22 as unknown as 21, makingChargePiasters: null }],
    ['negative making charge', { weightG: 5, karat: 21 as const, makingChargePiasters: -1 }],
    ['fractional making charge', { weightG: 5, karat: 21 as const, makingChargePiasters: 1.5 }],
  ])('rejects %s', (_name, piece) => {
    expect(() => computeBuySell(piece, GRAM24, SPREAD)).toThrow(RangeError)
  })

  it('rejects a bad price or Spread', () => {
    const piece = { weightG: 5, karat: 21 as const, makingChargePiasters: null }

    expect(() => computeBuySell(piece, 0, SPREAD)).toThrow(RangeError)
    expect(() => computeBuySell(piece, GRAM24, -1)).toThrow(RangeError)
    expect(() => computeBuySell(piece, GRAM24, 1.5)).toThrow(RangeError)
  })

  it('rejects numbers that do not fit in a safe integer', () => {
    expect(() =>
      computeBuySell({ weightG: 5, karat: 21, makingChargePiasters: Number.MAX_SAFE_INTEGER }, GRAM24, SPREAD),
    ).toThrow(RangeError)
  })
})

describe('computeBreakEven', () => {
  it('8 g of 21K bought for 45,427.61 EGP', () => {
    expect(
      computeBreakEven({ weightG: 8, karat: 21, purchasePricePiasters: 4542761 }, GRAM24, SPREAD),
    ).toEqual({
      pureWeightG: 7,
      spreadPiastersPerGram: 3000,
      breakEvenGram24Piasters: 651966,
      currentGram24Piasters: 641823,
      differencePiasters: 10143,
    })
  })

  it('the difference is negative when the price is already above break-even', () => {
    const result = computeBreakEven({ weightG: 10, karat: 24, purchasePricePiasters: 6000000 }, GRAM24, SPREAD)

    // 6,000,000 / 10 + 3000 = 603,000 which is below the current 641,823.
    expect(result.breakEvenGram24Piasters).toBe(603000)
    expect(result.differencePiasters).toBe(-38823)
  })

  it('selling at the break-even price returns the purchase price', () => {
    const result = computeBreakEven({ weightG: 10, karat: 24, purchasePricePiasters: 6500000 }, GRAM24, SPREAD)
    const sold = computeBuySell(
      { weightG: 10, karat: 24, makingChargePiasters: null },
      result.breakEvenGram24Piasters,
      SPREAD,
    )

    expect(result.breakEvenGram24Piasters).toBe(653000)
    expect(sold.sellTotalPiasters).toBe(6500000)
  })

  it('gives the same break-even as the Vault for one piece', () => {
    const calculator = computeBreakEven({ weightG: 8, karat: 21, purchasePricePiasters: 4542761 }, GRAM24, SPREAD)
    const vault = computeVaultSummary([{ weightG: 8, karat: 21, pricePiasters: 4542761 }], GRAM24, SPREAD)

    expect(calculator.breakEvenGram24Piasters).toBe(vault.breakEvenPricePerGramPiasters)
  })

  it('a purchase price of 0 breaks even at the Spread', () => {
    const result = computeBreakEven({ weightG: 5, karat: 24, purchasePricePiasters: 0 }, GRAM24, SPREAD)

    expect(result.breakEvenGram24Piasters).toBe(SPREAD)
  })

  it('rejects bad input', () => {
    const piece = { weightG: 5, karat: 21 as const, purchasePricePiasters: 1000 }

    expect(() => computeBreakEven({ ...piece, weightG: 0 }, GRAM24, SPREAD)).toThrow(RangeError)
    expect(() => computeBreakEven({ ...piece, purchasePricePiasters: -1 }, GRAM24, SPREAD)).toThrow(RangeError)
    expect(() => computeBreakEven({ ...piece, purchasePricePiasters: 1.5 }, GRAM24, SPREAD)).toThrow(RangeError)
    expect(() => computeBreakEven(piece, 0, SPREAD)).toThrow(RangeError)
    expect(() => computeBreakEven(piece, GRAM24, -1)).toThrow(RangeError)
  })
})

describe('computeMakingCharge', () => {
  it('8 g of 21K bought for 45,427.61 EGP', () => {
    expect(
      computeMakingCharge({ weightG: 8, karat: 21, totalPricePiasters: 4542761 }, GRAM24),
    ).toEqual({
      goldValuePiasters: 4492761,
      totalMakingPiasters: 50000,
      makingPerGramPiasters: 6250,
    })
  })

  it('rounds the making charge per gram', () => {
    // 12,345 piasters over 10 g = 1234.5 per gram, rounded to 1235.
    const result = computeMakingCharge({ weightG: 10, karat: 24, totalPricePiasters: 6418230 + 12345 }, GRAM24)

    expect(result.totalMakingPiasters).toBe(12345)
    expect(result.makingPerGramPiasters).toBe(1235)
  })

  it('is never negative when the price is below the gold value', () => {
    const result = computeMakingCharge({ weightG: 8, karat: 21, totalPricePiasters: 4000000 }, GRAM24)

    expect(result.totalMakingPiasters).toBe(0)
    expect(result.makingPerGramPiasters).toBe(0)
  })

  it('a price equal to the gold value has no making charge', () => {
    const result = computeMakingCharge({ weightG: 10, karat: 24, totalPricePiasters: 6418230 }, GRAM24)

    expect(result.totalMakingPiasters).toBe(0)
  })

  it('rejects bad input', () => {
    const piece = { weightG: 5, karat: 21 as const, totalPricePiasters: 1000 }

    expect(() => computeMakingCharge({ ...piece, weightG: 0 }, GRAM24)).toThrow(RangeError)
    expect(() => computeMakingCharge({ ...piece, totalPricePiasters: -1 }, GRAM24)).toThrow(RangeError)
    expect(() => computeMakingCharge({ ...piece, karat: 20 as unknown as 21 }, GRAM24)).toThrow(RangeError)
    expect(() => computeMakingCharge(piece, 0)).toThrow(RangeError)
  })
})

describe('makingChargePiasters', () => {
  it('is the price above the gold value, never negative', () => {
    expect(makingChargePiasters(1050, 1000)).toBe(50)
    expect(makingChargePiasters(1000, 1000)).toBe(0)
    expect(makingChargePiasters(900, 1000)).toBe(0)
  })
})