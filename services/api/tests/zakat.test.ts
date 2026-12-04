import { describe, expect, it } from 'vitest'
import {
  computeZakatStatus,
  decideHawl,
  findHawlStart,
  formatHijri,
  gregorianToHijri,
  hawlEndFor,
  hijriToGregorian,
  totalPureMg,
  type ZakatRecord,
} from '../src/domain/zakat.js'

const NISAB = 85
const RATE = 2.5
const GRAM24 = 641823 // piasters per gram of 24K
const NISAB_MG = 85_000

const gold = (weightG: number, karat: 24 | 21 | 18, purchasedOn: string): ZakatRecord => ({ weightG, karat, purchasedOn })

describe('Hijri dates (Umm al-Qura)', () => {
  it('converts a Gregorian date to Hijri', () => {
    expect(gregorianToHijri('2026-12-04')).toEqual({ year: 1448, month: 6, day: 24 })
    expect(gregorianToHijri('2025-03-01')).toEqual({ year: 1446, month: 9, day: 1 })
  })

  it('converts Hijri back to Gregorian', () => {
    expect(hijriToGregorian({ year: 1448, month: 6, day: 24 })).toBe('2026-12-04')
  })

  it('goes both ways for every day of 20 years', () => {
    const start = Date.UTC(2015, 0, 1)

    for (let i = 0; i < 7300; i++) {
      const iso = new Date(start + i * 86_400_000).toISOString().slice(0, 10)
      expect(hijriToGregorian(gregorianToHijri(iso))).toBe(iso)
    }
  })

  it('returns null for a Hijri date that does not exist', () => {
    expect(hijriToGregorian({ year: 1448, month: 6, day: 31 })).toBeNull()
  })

  it('formats with leading zeros', () => {
    expect(formatHijri({ year: 1448, month: 6, day: 4 })).toBe('1448-06-04')
  })

  it('rejects a date that is not real', () => {
    expect(() => gregorianToHijri('2026-02-30')).toThrow(RangeError)
    expect(() => gregorianToHijri('26-1-1')).toThrow(RangeError)
  })
})

describe('hawlEndFor: one Hijri year later', () => {
  it('ends on the same Hijri day of the next Hijri year', () => {
    const end = hawlEndFor('2026-12-04')

    expect(end).toBe('2027-11-23')
    expect(gregorianToHijri(end)).toEqual({ year: 1449, month: 6, day: 24 })
  })

  it('is about 354 days, not 365 (the Hijri year is shorter)', () => {
    const days = (Date.parse('2027-11-23') - Date.parse('2026-12-04')) / 86_400_000

    expect(days).toBe(354)
  })

  it('every start day gives the same Hijri day one year later, or the 29th when day 30 does not exist', () => {
    const start = Date.UTC(2024, 0, 1)

    for (let i = 0; i < 800; i++) {
      const iso = new Date(start + i * 86_400_000).toISOString().slice(0, 10)
      const from = gregorianToHijri(iso)
      const to = gregorianToHijri(hawlEndFor(iso))

      expect(to.year).toBe(from.year + 1)
      expect(to.month).toBe(from.month)
      expect(from.day === 30 ? [29, 30] : [from.day]).toContain(to.day)
    }
  })
})

describe('totalPureMg and findHawlStart', () => {
  it('adds the pure gold of every piece (24K equivalent)', () => {
    expect(totalPureMg([gold(8, 21, '2026-01-01'), gold(10, 24, '2026-01-02')])).toBe(17_000)
  })

  it('18K counts only its pure part', () => {
    expect(totalPureMg([gold(12, 18, '2026-01-01')])).toBe(9_000)
  })

  it('is the purchase date on which the nisab was first reached', () => {
    const records = [
      gold(40, 24, '2026-03-10'), // 40 g
      gold(30, 24, '2026-05-01'), // 70 g
      gold(20, 24, '2026-06-15'), // 90 g: the nisab is reached here
      gold(10, 24, '2026-09-01'),
    ]

    expect(findHawlStart(records, NISAB)).toBe('2026-06-15')
  })

  it('does not depend on the order of the list', () => {
    const records = [gold(10, 24, '2026-09-01'), gold(20, 24, '2026-06-15'), gold(40, 24, '2026-03-10'), gold(30, 24, '2026-05-01')]

    expect(findHawlStart(records, NISAB)).toBe('2026-06-15')
  })

  it('exactly 85 g of 24K reaches the nisab', () => {
    expect(findHawlStart([gold(85, 24, '2026-02-01')], NISAB)).toBe('2026-02-01')
  })

  it('the nisab is counted in pure gold: 90 g of 18K is only 67.5 g', () => {
    expect(findHawlStart([gold(90, 18, '2026-02-01')], NISAB)).toBeNull()
  })

  it('null when the nisab is never reached, and for no pieces', () => {
    expect(findHawlStart([gold(70, 24, '2026-02-01')], NISAB)).toBeNull()
    expect(findHawlStart([], NISAB)).toBeNull()
  })

  it('rejects bad input', () => {
    expect(() => findHawlStart([gold(0, 24, '2026-02-01')], NISAB)).toThrow(RangeError)
    expect(() => findHawlStart([gold(5, 22 as 24, '2026-02-01')], NISAB)).toThrow(RangeError)
    expect(() => findHawlStart([gold(5, 24, 'yesterday')], NISAB)).toThrow(RangeError)
    expect(() => findHawlStart([], 0)).toThrow(RangeError)
  })
})

describe('decideHawl', () => {
  const today = '2026-12-04'
  const base = { nisabG: NISAB, derivedStart: '2026-06-15', today }

  it('first time above the nisab: starts on the purchase date', () => {
    expect(decideHawl({ ...base, pureMg: 90_000, stored: null })).toEqual({ hawlStartOn: '2026-06-15', write: true })
  })

  it('first time, and no derived date: starts today', () => {
    expect(decideHawl({ ...base, derivedStart: null, pureMg: 90_000, stored: null })).toEqual({ hawlStartOn: today, write: true })
  })

  it('a running hawl keeps its start and writes nothing', () => {
    expect(decideHawl({ ...base, pureMg: 120_000, stored: { hawlStartOn: '2026-01-10' } })).toEqual({
      hawlStartOn: '2026-01-10',
      write: false,
    })
  })

  it('falling below the nisab resets the hawl', () => {
    expect(decideHawl({ ...base, pureMg: 60_000, stored: { hawlStartOn: '2026-01-10' } })).toEqual({ hawlStartOn: null, write: true })
  })

  it('exactly at the nisab is above it, one milligram less is below', () => {
    expect(decideHawl({ ...base, pureMg: NISAB_MG, stored: { hawlStartOn: '2026-01-10' } }).hawlStartOn).toBe('2026-01-10')
    expect(decideHawl({ ...base, pureMg: NISAB_MG - 1, stored: { hawlStartOn: '2026-01-10' } }).hawlStartOn).toBeNull()
  })

  it('below the nisab and nothing stored: nothing to write', () => {
    expect(decideHawl({ ...base, derivedStart: null, pureMg: 60_000, stored: null })).toEqual({ hawlStartOn: null, write: false })
    expect(decideHawl({ ...base, derivedStart: null, pureMg: 60_000, stored: { hawlStartOn: null } })).toEqual({
      hawlStartOn: null,
      write: false,
    })
  })

  it('above the nisab again after a reset: starts today, not on an old purchase date', () => {
    expect(decideHawl({ ...base, pureMg: 95_000, stored: { hawlStartOn: null } })).toEqual({ hawlStartOn: today, write: true })
  })
})

describe('computeZakatStatus', () => {
  const run = (over: Partial<Parameters<typeof computeZakatStatus>[0]> = {}) =>
    computeZakatStatus({
      pureMg: 90_000,
      nisabG: NISAB,
      ratePct: RATE,
      hawlStartOn: '2026-12-04',
      today: '2026-12-04',
      gram24Piasters: GRAM24,
      ...over,
    })

  it('90 g of pure gold with a hawl that has just started', () => {
    expect(run()).toEqual({
      pureWeightG: 90,
      nisabG: 85,
      ratePct: 2.5,
      aboveNisab: true,
      hawlStartGregorian: '2026-12-04',
      hawlStartHijri: '1448-06-24',
      hawlEndGregorian: '2027-11-23',
      hawlEndHijri: '1449-06-24',
      daysRemaining: 354,
      zakatDue: false,
      zakatDuePiasters: null,
    })
  })

  it('70 g is below the nisab: no hawl, nothing due', () => {
    expect(run({ pureMg: 70_000, hawlStartOn: null })).toEqual({
      pureWeightG: 70,
      nisabG: 85,
      ratePct: 2.5,
      aboveNisab: false,
      hawlStartGregorian: null,
      hawlStartHijri: null,
      hawlEndGregorian: null,
      hawlEndHijri: null,
      daysRemaining: null,
      zakatDue: false,
      zakatDuePiasters: null,
    })
  })

  it('counts the days left and is not due the day before the end', () => {
    const result = run({ today: '2027-11-22' })

    expect(result.daysRemaining).toBe(1)
    expect(result.zakatDue).toBe(false)
    expect(result.zakatDuePiasters).toBeNull()
  })

  it('is due on the last day of the hawl: 2.5% of the current value', () => {
    const result = run({ today: '2027-11-23' })

    // 90 g x 6418.23 EGP = 577,640.70 EGP; 2.5% = 14,441.02 EGP = 1,444,102 piasters (rounded).
    expect(result.daysRemaining).toBe(0)
    expect(result.zakatDue).toBe(true)
    expect(result.zakatDuePiasters).toBe(1_444_102)
  })

  it('stays due after the end, and days_remaining never goes below 0', () => {
    const result = run({ today: '2028-02-01' })

    expect(result.daysRemaining).toBe(0)
    expect(result.zakatDue).toBe(true)
  })

  it('above the nisab without a hawl start gives no hawl fields (never guessed)', () => {
    const result = run({ hawlStartOn: null })

    expect(result.aboveNisab).toBe(true)
    expect(result.hawlEndGregorian).toBeNull()
    expect(result.zakatDue).toBe(false)
  })

  it('the rate and the nisab come from the caller (settings), not from the code', () => {
    const result = run({ nisabG: 100, ratePct: 5, today: '2027-11-23', pureMg: 110_000 })

    expect(result.nisabG).toBe(100)
    expect(result.ratePct).toBe(5)
    // 110 g x 6418.23 EGP x 5% = 35,300.27 EGP = 3,530,027 piasters (rounded).
    expect(result.zakatDuePiasters).toBe(3_530_027)
  })

  it('rejects bad input', () => {
    expect(() => run({ ratePct: 0 })).toThrow(RangeError)
    expect(() => run({ nisabG: 0 })).toThrow(RangeError)
    expect(() => run({ gram24Piasters: 0 })).toThrow(RangeError)
    expect(() => run({ today: '2026-13-01' })).toThrow(RangeError)
    expect(() => run({ gram24Piasters: Number.MAX_VALUE, today: '2027-11-23' })).toThrow(RangeError)
  })
})