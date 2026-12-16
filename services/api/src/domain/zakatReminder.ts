import { hawlEndFor } from './zakat.js'

// Which users need a zakat reminder today (F-14). Pure function: no database, no HTTP, no clock.
// Dates are plain 'YYYY-MM-DD' strings. The caller passes `today`.

const DAY_MS = 24 * 60 * 60 * 1000

/** Remind this many days before the hawl ends. */
export const REMINDER_DAYS_BEFORE = [14, 1] as const

export type ActiveHawl = { userId: string; hawlStartOn: string }
export type ReminderDue = { userId: string; daysBefore: 14 | 1; hawlEndOn: string }

function isReminderDay(days: number): days is 14 | 1 {
  return (REMINDER_DAYS_BEFORE as readonly number[]).includes(days)
}

/** Users whose hawl ends in exactly 14 days or exactly 1 day. Keeps the input order and does not change the input. */
export function findUsersDueForReminder(hawls: readonly ActiveHawl[], today: string): ReminderDue[] {
  const todayMs = Date.parse(`${today}T00:00:00Z`)

  if (!/^\d{4}-\d{2}-\d{2}$/.test(today) || !Number.isFinite(todayMs)) {
    throw new RangeError('today must be a real date (YYYY-MM-DD)')
  }

  const due: ReminderDue[] = []

  for (const hawl of hawls) {
    const hawlEndOn = hawlEndFor(hawl.hawlStartOn)
    const days = Math.round((Date.parse(`${hawlEndOn}T00:00:00Z`) - todayMs) / DAY_MS)

    if (isReminderDay(days)) {
      due.push({ userId: hawl.userId, daysBefore: days, hawlEndOn })
    }
  }

  return due
}