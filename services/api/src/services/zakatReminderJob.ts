import cron from 'node-cron'
import type { ActiveHawlRow } from '../db/zakat.js'
import { findUsersDueForReminder, type ReminderDue } from '../domain/zakatReminder.js'
import { todayInEgypt } from './vaultInput.js'

// The daily zakat reminder job (F-14). For now it only PRINTS who needs a reminder (no Push yet).
// Like the price job, it never throws: a problem is logged and the next run tries again.

/** Every day at 09:00 Cairo time. */
export const ZAKAT_REMINDER_SCHEDULE = '0 9 * * *'
export const ZAKAT_REMINDER_TIMEZONE = 'Africa/Cairo'

export type ZakatReminderJobDeps = {
  listActiveHawls: () => Promise<ActiveHawlRow[]>
}

/** One run. Returns the users that were printed. `now` is a parameter only so tests can fix the date. */
export async function runZakatReminders(deps: ZakatReminderJobDeps, now: Date = new Date()): Promise<ReminderDue[]> {
  let hawls: ActiveHawlRow[]

  try {
    hawls = await deps.listActiveHawls()
  } catch (error) {
    console.error(`Zakat reminder job failed: ${error instanceof Error ? error.message : 'unknown error'}`)
    return []
  }

  const today = todayInEgypt(now)
  const printed: ReminderDue[] = []

  for (const hawl of hawls) {
    // One user at a time: a bad row is logged and does not stop the reminders of the others.
    try {
      for (const due of findUsersDueForReminder([hawl], today)) {
        console.log(`Zakat reminder: user ${due.userId} hawl ends ${due.hawlEndOn} (${due.daysBefore} day(s) left)`)
        printed.push(due)
      }
    } catch (error) {
      console.error(
        `Zakat reminder skipped user ${hawl.userId}: ${error instanceof Error ? error.message : 'unknown error'}`,
      )
    }
  }

  return printed
}

/** Starts the daily schedule. It does not run once at startup. */
export function startZakatReminderJob(
  deps: ZakatReminderJobDeps,
  schedule: string = ZAKAT_REMINDER_SCHEDULE,
) {
  return cron.schedule(
    schedule,
    async () => {
      await runZakatReminders(deps)
    },
    { timezone: ZAKAT_REMINDER_TIMEZONE },
  )
}