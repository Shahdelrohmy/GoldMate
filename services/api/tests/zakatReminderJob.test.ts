import cron from 'node-cron'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { hawlEndFor } from '../src/domain/zakat.js'
import {
  runZakatReminders,
  startZakatReminderJob,
  ZAKAT_REMINDER_SCHEDULE,
  ZAKAT_REMINDER_TIMEZONE,
} from '../src/services/zakatReminderJob.js'
import { fakeZakatRepo } from './helpers/fakeZakatRepo.js'

// Fixed dates only. Date arithmetic on strings with Date.UTC, never the real clock.
function addDays(iso: string, n: number): string {
  const ms = Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)) + n)
  return new Date(ms).toISOString().slice(0, 10)
}

const START = '2026-01-10'
const END = hawlEndFor(START)

/** 10:00 UTC is 12:00 or 13:00 in Cairo: the same calendar day. */
function nowWithDaysLeft(daysLeft: number): Date {
  return new Date(`${addDays(END, -daysLeft)}T10:00:00Z`)
}

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('runZakatReminders', () => {
  it('prints a user whose hawl ends in 14 days', async () => {
    const { repo } = fakeZakatRepo({ u14: START })
    const printed = await runZakatReminders(repo, nowWithDaysLeft(14))

    expect(printed).toEqual([{ userId: 'u14', daysBefore: 14, hawlEndOn: END }])
    expect(console.log).toHaveBeenCalledTimes(1)
    expect(console.log).toHaveBeenCalledWith(`Zakat reminder: user u14 hawl ends ${END} (14 day(s) left)`)
  })

  it('prints a user whose hawl ends in 1 day', async () => {
    const { repo } = fakeZakatRepo({ u1: START })
    const printed = await runZakatReminders(repo, nowWithDaysLeft(1))

    expect(printed).toEqual([{ userId: 'u1', daysBefore: 1, hawlEndOn: END }])
    expect(console.log).toHaveBeenCalledWith(`Zakat reminder: user u1 hawl ends ${END} (1 day(s) left)`)
  })

  it.each([0, 2, 13, 15, 100])('prints nobody when %i days are left', async (daysLeft) => {
    const { repo } = fakeZakatRepo({ u: START })

    expect(await runZakatReminders(repo, nowWithDaysLeft(daysLeft))).toEqual([])
    expect(console.log).not.toHaveBeenCalled()
  })

  it('ignores a user whose hawl was reset (no start date)', async () => {
    const { repo } = fakeZakatRepo({ reset: null })

    expect(await runZakatReminders(repo, nowWithDaysLeft(14))).toEqual([])
  })

  it('a bad row is logged and the other users still get their reminder', async () => {
    const deps = {
      listActiveHawls: async () => [
        { userId: 'bad', hawlStartOn: 'not-a-date' },
        { userId: 'good', hawlStartOn: START },
      ],
    }
    const printed = await runZakatReminders(deps, nowWithDaysLeft(14))

    expect(printed.map((p) => p.userId)).toEqual(['good'])
    expect(console.error).toHaveBeenCalledTimes(1)
  })

  it('a failing read is only logged: nothing is thrown', async () => {
    const deps = {
      listActiveHawls: async (): Promise<never> => {
        throw new Error('read active hawls: Database unavailable')
      },
    }

    expect(await runZakatReminders(deps, nowWithDaysLeft(14))).toEqual([])
    expect(console.error).toHaveBeenCalledWith(
      'Zakat reminder job failed: read active hawls: Database unavailable',
    )
  })
})

describe('startZakatReminderJob', () => {
  it('runs every day at 09:00 Cairo time', () => {
    expect(ZAKAT_REMINDER_SCHEDULE).toBe('0 9 * * *')
    expect(ZAKAT_REMINDER_TIMEZONE).toBe('Africa/Cairo')
    expect(cron.validate(ZAKAT_REMINDER_SCHEDULE)).toBe(true)
  })

  it('does not read anything when it starts', async () => {
    const listActiveHawls = vi.fn(async () => [])
    const task = startZakatReminderJob({ listActiveHawls })

    await task.stop()

    expect(listActiveHawls).not.toHaveBeenCalled()
  })
})