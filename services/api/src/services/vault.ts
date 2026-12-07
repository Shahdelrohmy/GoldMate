import { z } from 'zod'
import type { GoldRecord, GoldRecordFields, VaultRepo } from '../db/vault.js'
import { gramPrice24Piasters } from '../domain/gold.js'
import { readPremiumPct } from './marketPremium.js'
import { computeVaultSummary } from '../domain/vault.js'
import { AppError } from '../middleware/error.js'

// Vault business rules (F-08, F-13). HTTP lives in routes/, queries in db/, formulas in domain/.

/** app_settings key of the Spread: a fixed amount per gram of 24K, in piasters. Edited by the Admin. */
export const SPREAD_SETTING_KEY = 'default_spread_piasters_per_gram'

const recordNotFound = () => new AppError(404, 'not_found', 'Gold record not found')

/** The price already includes the making charge, so making can never be more than the price. */
function assertMakingWithinPrice(price: number, making: number | null): void {
  if (making !== null && making > price) {
    throw new AppError(400, 'validation_failed', 'making_charge_piasters cannot be more than price_piasters')
  }
}

/** Invoice images live in invoices/<user id>/<file name>; a record may only point inside its owner's folder. */
function assertOwnInvoicePath(ownerId: string, path: string | null | undefined): void {
  if (path === null || path === undefined) return
  const [folder, file, ...rest] = path.split('/')
  if (folder !== ownerId || !file || file === '.' || file === '..' || rest.length > 0) {
    throw new AppError(400, 'validation_failed', 'invoice_image_path must be <your user id>/<file name>')
  }
}

/** A malformed id cannot match any record: answer 404 instead of letting the database fail. */
function assertRecordId(id: string): void {
  if (!z.guid().safeParse(id).success) throw recordNotFound()
}

export function listRecords(repo: VaultRepo, ownerId: string): Promise<GoldRecord[]> {
  return repo.list(ownerId)
}

export async function getRecord(repo: VaultRepo, ownerId: string, id: string): Promise<GoldRecord> {
  assertRecordId(id)
  const record = await repo.find(ownerId, id)
  if (!record) throw recordNotFound()
  return record
}

export async function addRecord(repo: VaultRepo, ownerId: string, input: GoldRecordFields): Promise<GoldRecord> {
  assertMakingWithinPrice(input.price_piasters, input.making_charge_piasters)
  assertOwnInvoicePath(ownerId, input.invoice_image_path)
  return repo.insert(ownerId, input)
}

export async function updateRecord(
  repo: VaultRepo,
  ownerId: string,
  id: string,
  changes: Partial<GoldRecordFields>,
): Promise<GoldRecord> {
  const current = await getRecord(repo, ownerId, id)
  // Check the record as it will look after the change, not only the fields that were sent.
  const next = { ...current, ...changes }
  assertMakingWithinPrice(next.price_piasters, next.making_charge_piasters)
  assertOwnInvoicePath(ownerId, changes.invoice_image_path)
  const updated = await repo.update(ownerId, id, changes)
  if (!updated) throw recordNotFound()
  return updated
}

export async function deleteRecord(repo: VaultRepo, ownerId: string, id: string): Promise<void> {
  assertRecordId(id)
  const deleted = await repo.remove(ownerId, id)
  if (!deleted) throw recordNotFound()
  await deleteInvoiceIfUnused(repo, ownerId, deleted.invoice_image_path)
}

/**
 * Removes the invoice image of a deleted record. The record is already gone, so a Storage failure is only logged
 * (without the path: AGENTS.md, never log invoice data). Another record may use the same image: then it stays.
 */
async function deleteInvoiceIfUnused(repo: VaultRepo, ownerId: string, path: string | null): Promise<void> {
  if (!path?.startsWith(`${ownerId}/`)) return
  try {
    const stillUsed = (await repo.list(ownerId)).some((r) => r.invoice_image_path === path)
    if (!stillUsed) await repo.removeInvoice(path)
  } catch {
    console.error('Could not delete the invoice image of a deleted gold record')
  }
}

/** The 8 Vault numbers, in the VaultSummary shape of contracts/openapi.yaml. */
export async function getSummary(repo: VaultRepo, ownerId: string) {
  const [records, price, setting, premiumPct] = await Promise.all([
    repo.list(ownerId),
    repo.latestPrice(),
    repo.setting(SPREAD_SETTING_KEY),
    readPremiumPct((key) => repo.setting(key)),
  ])
  if (!price) throw new AppError(404, 'price_unavailable', 'No price data available')

  // Never guess a Spread: without the Admin value the selling numbers would be wrong.
  const spread = z.int().min(0).safeParse(setting)
  if (!spread.success) {
    console.error(`app_settings.${SPREAD_SETTING_KEY} is missing or not a whole number of piasters`)
    throw new AppError(500, 'internal_error', 'Something went wrong')
  }

  const summary = computeVaultSummary(
    records.map((r) => ({ weightG: r.weight_g, karat: r.karat, pricePiasters: r.price_piasters })),
    gramPrice24Piasters(price.ounceUsd, price.usdEgp, premiumPct),
    spread.data,
  )

  return {
    total_weight_g: summary.totalWeightG,
    pure_weight_g: summary.pureWeightG,
    total_invested_piasters: summary.totalInvestedPiasters,
    average_cost_per_gram_piasters: summary.averageCostPerGramPiasters,
    current_value_piasters: summary.currentValuePiasters,
    selling_value_piasters: summary.sellingValuePiasters,
    profit_loss_piasters: summary.profitLossPiasters,
    break_even_price_per_gram_piasters: summary.breakEvenPricePerGramPiasters,
    return_pct: summary.returnPct,
    is_estimate: true,
  }
}
