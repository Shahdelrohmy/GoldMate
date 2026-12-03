import { z } from 'zod'
import type { GoldRecord, GoldRecordFields, VaultRepo } from '../db/vault.js'
import { AppError } from '../middleware/error.js'

// Vault business rules (F-08). HTTP lives in routes/, queries in db/.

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
  if (!(await repo.remove(ownerId, id))) throw recordNotFound()
}
