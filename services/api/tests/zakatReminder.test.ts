import { describe, expect, it } from 'vitest'
import { hawlEndFor } from '../src/domain/zakat.js'
import { findUsersDueForReminder, REMINDER_DAYS_BEFORE, type ActiveHawl } from '../src/domain/zakatReminder.js'

const DAY_MS = 24 * 60 * 60 * 1000

// Date arithmetic on strings with Date.UTC. Never the real clock.
function addDays(iso: string, n: number): string {
  const ms = Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)) + n)
  return new Date(ms).toISOString().slice(0, 10)
}

function dayDiff(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS)
}

/** A start date whose hawl ends exactly `days` after `today`, or null (a few end dates cannot be reached). */
function startEndingIn(today: string, days: number): string | null {
  for (let offset = -420; offset <= -300; offset++) {
    const start = addDays(today, offset)
    if (dayDiff(today, hawlEndFor(start)) === days) return start
  }
  return null
}

const START = '2026-01-10'
const END = hawlEndFor(START)

function remind(daysLeft: number) {
  return findUsersDueForReminder([{ userId: 'u1', hawlStartOn: START }], addDays(END, -daysLeft))
}

describe('findUsersDueForReminder', () => {
  it('has the two reminder days: 14 and 1', () => {
    expect([...REMINDER_DAYS_BEFORE]).toEqual([14, 1])
  })

  it('reminds 14 days before the hawl ends', () => {
    expect(remind(14)).toEqual([{ userId: 'u1', daysBefore: 14, hawlEndOn: END }])
  })

  it('reminds 1 day before the hawl ends', () => {
    expect(remind(1)).toEqual([{ userId: 'u1', daysBefore: 1, hawlEndOn: END }])
  })

  it.each([0, 2, 13, 15, -1, -30])('does not remind when %i days are left', (daysLeft) => {
    expect(remind(daysLeft)).toEqual([])
  })

  it('several users: only the matching ones, in input order', () => {
    let found: { today: string; start14: string; start1: string } | null = null

    for (let k = 0; k < 60 && found === null; k++) {
      const today = addDays('2026-06-01', k)
      const start14 = startEndingIn(today, 14)
      const start1 = startEndingIn(today, 1)
      if (start14 !== null && start1 !== null) found = { today, start14, start1 }
    }

    expect(found).not.toBeNull()
    const { today, start14, start1 } = found!

    const hawls: ActiveHawl[] = [
      { userId: 'a', hawlStartOn: start14 },
      { userId: 'far', hawlStartOn: addDays(start14, -200) },
      { userId: 'b', hawlStartOn: start1 },
      { userId: 'c', hawlStartOn: start14 },
    ]

    expect(findUsersDueForReminder(hawls, today)).toEqual([
      { userId: 'a', daysBefore: 14, hawlEndOn: hawlEndFor(start14) },
      { userId: 'b', daysBefore: 1, hawlEndOn: hawlEndFor(start1) },
      { userId: 'c', daysBefore: 14, hawlEndOn: hawlEndFor(start14) },
    ])
  })

  it('an empty list gives an empty result', () => {
    expect(findUsersDueForReminder([], '2026-12-16')).toEqual([])
  })

  it('does not change the input', () => {
    const hawls: readonly ActiveHawl[] = Object.freeze([
      Object.freeze({ userId: 'u1', hawlStartOn: START }),
      Object.freeze({ userId: 'u2', hawlStartOn: '2026-03-01' }),
    ])
    const copy = JSON.parse(JSON.stringify(hawls))

    findUsersDueForReminder(hawls, addDays(END, -14))

    expect(hawls).toEqual(copy)
  })

  it('rejects a today that is not a real date', () => {
    expect(() => findUsersDueForReminder([], '2026-13-40')).toThrow(RangeError)
    expect(() => findUsersDueForReminder([], 'tomorrow')).toThrow(RangeError)
  })
})