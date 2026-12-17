import { describe, expect, it } from 'vitest'
import { bayesianRating, reviewWeight, type RatingSettings } from '../src/domain/rating.js'

// Starting values from the W4 plan (migration 20261217000200).
const defaults: RatingSettings = { priorMean: 3.5, priorWeight: 5, lowStarWeight: 2 }

describe('reviewWeight', () => {
  it('weighs 1 and 2 stars by low_star_weight', () => {
    expect(reviewWeight(1, 2)).toBe(2)
    expect(reviewWeight(2, 2)).toBe(2)
  })

  it('weighs 3, 4 and 5 stars as 1', () => {
    expect(reviewWeight(3, 2)).toBe(1)
    expect(reviewWeight(4, 2)).toBe(1)
    expect(reviewWeight(5, 2)).toBe(1)
  })

  it('rejects stars outside 1 to 5', () => {
    expect(() => reviewWeight(0, 2)).toThrow(RangeError)
    expect(() => reviewWeight(6, 2)).toThrow(RangeError)
    expect(() => reviewWeight(3.5, 2)).toThrow(RangeError)
  })
})

describe('bayesianRating (hand-calculated)', () => {
  it('is null without reviews', () => {
    expect(bayesianRating([], defaults)).toBeNull()
  })

  it('one 5 star review is not 5.0: (5*3.5 + 5) / (5 + 1) = 3.75', () => {
    expect(bayesianRating([5], defaults)).toBe(3.75)
  })

  it('one 1 star review is not 1.0: (17.5 + 2*1) / (5 + 2) = 2.7857 -> 2.79', () => {
    expect(bayesianRating([1], defaults)).toBe(2.79)
  })

  it('mixed [5, 5, 1]: (17.5 + 5 + 5 + 2) / (5 + 1 + 1 + 2) = 29.5 / 9 = 3.2777 -> 3.28', () => {
    expect(bayesianRating([5, 5, 1], defaults)).toBe(3.28)
  })

  it('two 2 star reviews: (17.5 + 4 + 4) / (5 + 4) = 25.5 / 9 = 2.8333 -> 2.83', () => {
    expect(bayesianRating([2, 2], defaults)).toBe(2.83)
  })

  it('a bad review pulls down more than a good one pushes up', () => {
    const afterBad = bayesianRating([5, 5, 5, 1], defaults) as number
    const afterGood = bayesianRating([5, 5, 5, 5], defaults) as number
    expect(afterGood - afterBad).toBeGreaterThan(0.5)
  })

  it('many 5 star reviews move toward 5: (17.5 + 500) / 105 = 4.9285 -> 4.93', () => {
    expect(bayesianRating(Array(100).fill(5), defaults)).toBe(4.93)
  })

  it('reads the numbers from the settings: prior 3, weight 2, low star 3, [2, 4]', () => {
    // weights 3 and 1: (2*3 + 6 + 4) / (2 + 3 + 1) = 16 / 6 = 2.6667 -> 2.67
    expect(bayesianRating([2, 4], { priorMean: 3, priorWeight: 2, lowStarWeight: 3 })).toBe(2.67)
  })

  it('does not depend on the order of the reviews', () => {
    expect(bayesianRating([1, 5, 3, 4], defaults)).toBe(bayesianRating([4, 3, 5, 1], defaults))
  })

  it('stays between 1 and 5', () => {
    expect(bayesianRating(Array(50).fill(1), defaults) as number).toBeGreaterThanOrEqual(1)
    expect(bayesianRating(Array(50).fill(5), defaults) as number).toBeLessThanOrEqual(5)
  })

  it('rejects an invalid star value', () => {
    expect(() => bayesianRating([5, 7], defaults)).toThrow(RangeError)
  })
})