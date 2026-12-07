import { isKarat, type Karat } from './gold.js'

// Zakat rules (F-14). Pure functions: no database, no HTTP, no clock (the caller passes `today`).
// Dates are plain 'YYYY-MM-DD' strings in UTC. Money = integer piasters. This is a calculation aid, NOT a fatwa.
//
// Hijri dates use the Umm al-Qura calendar built into Node (Intl), with no extra package.
// Umm al-Qura is the Saudi calendar and is not based on moon sighting, so a date can be one day off
// from the one Dar al-Ifta announces. The app must keep the "this is not a fatwa" notice next to it.

const DAY_MS = 24 * 60 * 60 * 1000

export type HijriDate = { year: number; month: number; day: number }

export type ZakatRecord = {
  weightG: number
  karat: Karat
  /** YYYY-MM-DD */
  purchasedOn: string
}

const hijriFormat = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
  timeZone: 'UTC',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
})

function parseIso(iso: string): number {
  const ms = Date.parse(`${iso}T00:00:00Z`)

  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso) || !Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== iso) {
    throw new RangeError('date must be a real date (YYYY-MM-DD)')
  }

  return ms
}

function toIso(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10)
}

export function gregorianToHijri(iso: string): HijriDate {
  const parts = hijriFormat.formatToParts(new Date(parseIso(iso)))
  const read = (type: string): number => Number(parts.find((p) => p.type === type)?.value)
  const result = { year: read('year'), month: read('month'), day: read('day') }

  if (![result.year, result.month, result.day].every(Number.isInteger)) {
    throw new RangeError('this runtime cannot convert to the Hijri calendar')
  }

  return result
}

/** Hijri to Gregorian. Intl only formats, so we start from an estimate and check the days around it. Null if the date does not exist. */
export function hijriToGregorian(hijri: HijriDate): string | null {
  const estimateDays = (hijri.year - 1) * 354.367 + (hijri.month - 1) * 29.5306 + (hijri.day - 1)
  const estimateMs = Date.UTC(622, 6, 16) + Math.round(estimateDays) * DAY_MS

  for (let offset = -7; offset <= 7; offset++) {
    const iso = toIso(estimateMs + offset * DAY_MS)
    const found = gregorianToHijri(iso)

    if (found.year === hijri.year && found.month === hijri.month && found.day === hijri.day) {
      return iso
    }
  }

  return null
}

export function formatHijri(hijri: HijriDate): string {
  return `${hijri.year}-${String(hijri.month).padStart(2, '0')}-${String(hijri.day).padStart(2, '0')}`
}

/** The same Hijri day one Hijri year later (day 30 becomes 29 when that month has only 29 days). */
export function hawlEndFor(startIso: string): string {
  const start = gregorianToHijri(startIso)

  for (let day = start.day; day >= Math.min(start.day, 29); day--) {
    const end = hijriToGregorian({ year: start.year + 1, month: start.month, day })

    if (end !== null) {
      return end
    }
  }

  throw new RangeError('cannot find the end of the hawl')
}

function pureMilligrams(records: readonly Pick<ZakatRecord, 'weightG' | 'karat'>[]): number {
  let pureMg = 0

  for (const r of records) {
    if (!Number.isFinite(r.weightG) || r.weightG <= 0) {
      throw new RangeError('weightG must be positive')
    }

    if (!isKarat(r.karat)) {
      throw new RangeError('karat must be 24, 21, or 18')
    }

    pureMg += (Math.round(r.weightG * 1000) * r.karat) / 24
  }

  return pureMg
}

/** Pure (24K equivalent) weight of all pieces, in milligrams. */
export function totalPureMg(records: readonly ZakatRecord[]): number {
  return pureMilligrams(records)
}

function nisabMilligrams(nisabG: number): number {
  if (!Number.isFinite(nisabG) || nisabG <= 0) {
    throw new RangeError('nisabG must be positive')
  }

  return Math.round(nisabG * 1000)
}

/**
 * The purchase date on which the pure weight, adding pieces from the oldest, first reached the nisab.
 * Null when the pieces never reach it.
 */
export function findHawlStart(records: readonly ZakatRecord[], nisabG: number): string | null {
  const nisabMg = nisabMilligrams(nisabG)
  const sorted = [...records].sort((a, b) => a.purchasedOn.localeCompare(b.purchasedOn))
  let runningMg = 0

  for (const record of sorted) {
    parseIso(record.purchasedOn)
    runningMg += pureMilligrams([record])

    if (runningMg >= nisabMg) {
      return record.purchasedOn
    }
  }

  return null
}

/** What zakat_state holds. `null` = the user has no row yet. A row with hawlStartOn null = the hawl was reset. */
export type StoredHawl = { hawlStartOn: string | null } | null

export type HawlDecision = {
  hawlStartOn: string | null
  /** True when zakat_state must be written. */
  write: boolean
}

/**
 * Rules (decided with the TL):
 * - below the nisab: no hawl. If one was running it is reset (null). Nothing is written for a user who never had one.
 * - above the nisab with a hawl running: it keeps going.
 * - above the nisab, never had a row: starts on the purchase date the nisab was reached.
 * - above the nisab after a reset: starts today (the day the API noticed), never on an old purchase date.
 */
export function decideHawl(input: {
  pureMg: number
  nisabG: number
  /** From findHawlStart. */
  derivedStart: string | null
  stored: StoredHawl
  today: string
}): HawlDecision {
  parseIso(input.today)
  const above = input.pureMg >= nisabMilligrams(input.nisabG)

  if (!above) {
    return { hawlStartOn: null, write: input.stored !== null && input.stored.hawlStartOn !== null }
  }

  if (input.stored?.hawlStartOn) {
    return { hawlStartOn: input.stored.hawlStartOn, write: false }
  }

  if (input.stored === null) {
    return { hawlStartOn: input.derivedStart ?? input.today, write: true }
  }

  return { hawlStartOn: input.today, write: true }
}

export type ZakatResult = {
  pureWeightG: number
  nisabG: number
  ratePct: number
  aboveNisab: boolean
  hawlStartGregorian: string | null
  hawlStartHijri: string | null
  hawlEndGregorian: string | null
  hawlEndHijri: string | null
  /** Days until the hawl ends. 0 once it is complete. Null without a hawl. */
  daysRemaining: number | null
  /** Above the nisab and a full Hijri year has passed. */
  zakatDue: boolean
  /** rate x current value (before the Spread). Only when zakat is due, otherwise null. */
  zakatDuePiasters: number | null
}

export function computeZakatStatus(input: {
  pureMg: number
  nisabG: number
  ratePct: number
  hawlStartOn: string | null
  today: string
  gram24Piasters: number
}): ZakatResult {
  const todayMs = parseIso(input.today)
  const nisabMg = nisabMilligrams(input.nisabG)

  if (!Number.isFinite(input.ratePct) || input.ratePct <= 0) {
    throw new RangeError('ratePct must be positive')
  }

  if (!Number.isFinite(input.gram24Piasters) || input.gram24Piasters <= 0) {
    throw new RangeError('gram24Piasters must be positive')
  }

  const above = input.pureMg >= nisabMg
  const base = {
    pureWeightG: Math.round(input.pureMg) / 1000,
    nisabG: input.nisabG,
    ratePct: input.ratePct,
    aboveNisab: above,
  }

  if (!above || input.hawlStartOn === null) {
    return {
      ...base,
      hawlStartGregorian: null,
      hawlStartHijri: null,
      hawlEndGregorian: null,
      hawlEndHijri: null,
      daysRemaining: null,
      zakatDue: false,
      zakatDuePiasters: null,
    }
  }

  const end = hawlEndFor(input.hawlStartOn)
  const daysRemaining = Math.max(0, Math.round((parseIso(end) - todayMs) / DAY_MS))
  const zakatDue = daysRemaining === 0
  const duePiasters = Math.round((input.pureMg * input.gram24Piasters * input.ratePct) / 100_000)

  if (!Number.isSafeInteger(duePiasters)) {
    throw new RangeError('zakat amount is outside the safe integer range')
  }

  return {
    ...base,
    hawlStartGregorian: input.hawlStartOn,
    hawlStartHijri: formatHijri(gregorianToHijri(input.hawlStartOn)),
    hawlEndGregorian: end,
    hawlEndHijri: formatHijri(gregorianToHijri(end)),
    daysRemaining,
    zakatDue,
    zakatDuePiasters: zakatDue ? duePiasters : null,
  }
}