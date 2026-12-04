import { describe, expect, it } from 'vitest'
import {
  changePct,
  keepLastPointPerDay,
  rangeStart,
  usesDailyPoints,
} from '../src/domain/priceHistory.js'

describe('rangeStart', () => {
  const now = new Date('2026-12-02T12:00:00.000Z')

  it('goes back 7, 30, 90 and 365 days', () => {
    expect(rangeStart('1W', now).toISOString()).toBe('2026-11-25T12:00:00.000Z')
    expect(rangeStart('1M', now).toISOString()).toBe('2026-11-02T12:00:00.000Z')
    expect(rangeStart('3M', now).toISOString()).toBe('2026-09-03T12:00:00.000Z')
    expect(rangeStart('1Y', now).toISOString()).toBe('2025-12-02T12:00:00.000Z')
  })

  it('does not change the date it was given', () => {
    rangeStart('1W', now)
    expect(now.toISOString()).toBe('2026-12-02T12:00:00.000Z')
  })
})

describe('usesDailyPoints', () => {
  it('is true only for 3M and 1Y', () => {
    expect(usesDailyPoints('1W')).toBe(false)
    expect(usesDailyPoints('1M')).toBe(false)
    expect(usesDailyPoints('3M')).toBe(true)
    expect(usesDailyPoints('1Y')).toBe(true)
  })
})

describe('keepLastPointPerDay', () => {
  it('returns an empty list for an empty list', () => {
    expect(keepLastPointPerDay([])).toEqual([])
  })

  it('keeps the last point of each day', () => {
    const result = keepLastPointPerDay([
      { at: '2026-11-26T01:00:00.000Z', gram_price_piasters: 100 },
      { at: '2026-11-26T13:00:00.000Z', gram_price_piasters: 110 },
      { at: '2026-11-26T22:00:00.000Z', gram_price_piasters: 120 },
      { at: '2026-11-27T05:00:00.000Z', gram_price_piasters: 130 },
    ])

    expect(result).toEqual([
      { at: '2026-11-26T22:00:00.000Z', gram_price_piasters: 120 },
      { at: '2026-11-27T05:00:00.000Z', gram_price_piasters: 130 },
    ])
  })

  it('splits days at UTC midnight', () => {
    const result = keepLastPointPerDay([
      { at: '2026-11-26T23:59:59.000Z', gram_price_piasters: 100 },
      { at: '2026-11-27T00:00:00.000Z', gram_price_piasters: 200 },
    ])

    expect(result).toHaveLength(2)
  })

  it('reads a time with an offset as UTC', () => {
    // 01:30 at +02:00 is 23:30 UTC on the 26th, the same UTC day as the first point.
    const result = keepLastPointPerDay([
      { at: '2026-11-26T20:00:00.000Z', gram_price_piasters: 100 },
      { at: '2026-11-27T01:30:00+02:00', gram_price_piasters: 150 },
    ])

    expect(result).toEqual([
      { at: '2026-11-27T01:30:00+02:00', gram_price_piasters: 150 },
    ])
  })
})

describe('changePct', () => {
  it('is positive when the price went up', () => {
    expect(changePct(100, 110)).toBe(10)
  })

  it('is negative when the price went down', () => {
    expect(changePct(200, 150)).toBe(-25)
  })

  it('is 0 when nothing changed', () => {
    expect(changePct(100, 100)).toBe(0)
  })

  it('rounds to 2 decimals', () => {
    expect(changePct(641823, 650615)).toBe(1.37)
  })

  it('is never -0', () => {
    expect(Object.is(changePct(1000000, 999999), 0)).toBe(true)
  })

  it('is null when the first value is zero or invalid', () => {
    expect(changePct(0, 100)).toBeNull()
    expect(changePct(-5, 100)).toBeNull()
    expect(changePct(Number.NaN, 100)).toBeNull()
    expect(changePct(100, Number.POSITIVE_INFINITY)).toBeNull()
  })
})