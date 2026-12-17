import { z } from 'zod'
import type { VaultRepo } from '../db/vault.js'
import type { ZakatRepo } from '../db/zakat.js'
import { gramPrice24Piasters } from '../domain/gold.js'
import { readPremiumPct } from './marketPremium.js'
import { computeZakatStatus, decideHawl, findHawlStart, totalPureMg, type ZakatRecord } from '../domain/zakat.js'
import { AppError } from '../middleware/error.js'
import { todayInEgypt } from './vaultInput.js'
import type { ZakatPaymentInput } from './zakatInput.js'

// Zakat business rules (F-14). HTTP lives in routes/, queries in db/, formulas in domain/.

/** app_settings keys. Edited by the Admin, never hard-coded. */
export const NISAB_SETTING_KEY = 'zakat_nisab_g'
export const RATE_SETTING_KEY = 'zakat_rate'

export const ZAKAT_DISCLAIMER = 'This is a calculation aid, not a fatwa.'

// Never guess a setting: a wrong nisab or rate would give a wrong zakat answer.
function settingError(key: string): AppError {
  console.error(`app_settings.${key} is missing or not valid`)
  return new AppError(500, 'internal_error', 'Something went wrong')
}

async function readNisabG(repo: VaultRepo): Promise<number> {
  const nisab = z.number().positive().safeParse(await repo.setting(NISAB_SETTING_KEY))

  if (!nisab.success) {
    throw settingError(NISAB_SETTING_KEY)
  }

  return nisab.data
}

/** The setting is a fraction (0.025). The API answers in percent (2.5). */
async function readRatePct(repo: VaultRepo): Promise<number> {
  const rate = z.number().positive().max(1).safeParse(await repo.setting(RATE_SETTING_KEY))

  if (!rate.success) {
    throw settingError(RATE_SETTING_KEY)
  }

  return Math.round(rate.data * 100 * 1000) / 1000
}

/**
 * Starts or resets the hawl of one user, from the pieces they hold now. Needs no price.
 * Writes zakat_state only when the hawl starts or resets (rules: decideHawl in domain/zakat.ts).
 * Called when /zakat/status is read and after every change in the Vault.
 * `now` is a parameter only so tests can fix the date.
 */
export async function refreshHawl(vaultRepo: VaultRepo, zakatRepo: ZakatRepo, userId: string, now: Date = new Date()) {
  const [records, nisabG, stored] = await Promise.all([
    vaultRepo.list(userId),
    readNisabG(vaultRepo),
    zakatRepo.getHawl(userId),
  ])

  const zakatRecords: ZakatRecord[] = records.map((r) => ({
    weightG: r.weight_g,
    karat: r.karat,
    purchasedOn: r.purchased_on,
  }))

  const pureMg = totalPureMg(zakatRecords)

  const decision = decideHawl({
    pureMg,
    nisabG,
    derivedStart: findHawlStart(zakatRecords, nisabG),
    stored,
    today: todayInEgypt(now),
  })

  if (decision.write) {
    await zakatRepo.saveHawlStart(userId, decision.hawlStartOn)
  }

  return { pureMg, nisabG, hawlStartOn: decision.hawlStartOn }
}

/** The zakat status of one user. `now` is a parameter only so tests can fix the date. */
export async function getZakatStatus(vaultRepo: VaultRepo, zakatRepo: ZakatRepo, userId: string, now: Date = new Date()) {
  const [hawl, price, ratePct, premiumPct, lastPaidOn] = await Promise.all([
    refreshHawl(vaultRepo, zakatRepo, userId, now),
    vaultRepo.latestPrice(),
    readRatePct(vaultRepo),
    readPremiumPct((key) => vaultRepo.setting(key)),
    zakatRepo.lastPaidOn(userId),
  ])

  if (!price) {
    throw new AppError(404, 'price_unavailable', 'No price data available')
  }

  const result = computeZakatStatus({
    pureMg: hawl.pureMg,
    nisabG: hawl.nisabG,
    ratePct,
    hawlStartOn: hawl.hawlStartOn,
    today: todayInEgypt(now),
    gram24Piasters: gramPrice24Piasters(price.ounceUsd, price.usdEgp, premiumPct),
  })

  return {
    pure_weight_g: result.pureWeightG,
    nisab_g: result.nisabG,
    rate_pct: result.ratePct,
    above_nisab: result.aboveNisab,
    hawl_start_gregorian: result.hawlStartGregorian,
    hawl_start_hijri: result.hawlStartHijri,
    hawl_end_gregorian: result.hawlEndGregorian,
    hawl_end_hijri: result.hawlEndHijri,
    days_remaining: result.daysRemaining,
    is_due: result.zakatDue,
    zakat_due_piasters: result.zakatDuePiasters,
    last_paid_on: lastPaidOn,
    disclaimer: ZAKAT_DISCLAIMER,
    is_estimate: true,
  }
}

/**
 * "I paid zakat" (F-14): saves one payment and returns the new status.
 * It never touches the hawl: only the payment row is written.
 * The price is checked BEFORE saving, so a 404 never leaves a saved payment behind.
 */
export async function recordZakatPayment(
  vaultRepo: VaultRepo,
  zakatRepo: ZakatRepo,
  userId: string,
  input: ZakatPaymentInput,
  now: Date = new Date(),
) {
  if (!(await vaultRepo.latestPrice())) {
    throw new AppError(404, 'price_unavailable', 'No price data available')
  }

  await zakatRepo.addPayment(userId, input.paid_on, input.amount_piasters)

  return getZakatStatus(vaultRepo, zakatRepo, userId, now)
}
/**
 * A change in the Vault can start or reset the hawl (F-14). The Vault change is already saved,
 * so a failure here is only logged (no details, AGENTS.md) and never fails the request.
 */
export async function refreshHawlAfterVaultChange(vault: VaultRepo, zakat: ZakatRepo | undefined, userId: string): Promise<void> {
  if (!zakat) return
  try {
    await refreshHawl(vault, zakat, userId)
  } catch {
    console.error('Could not refresh the zakat hawl after a Vault change')
  }
}
