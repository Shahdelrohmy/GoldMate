import type { AccountRepo } from '../db/account.js'
import type { ConsentsRepo } from '../db/consents.js'

// F-05 business rules. HTTP lives in routes/, queries in db/.

/** Everything stored about one user. Invoice images are not inside (only their paths in gold_records). */
export async function exportMyData(account: AccountRepo, consents: ConsentsRepo, userId: string, now: Date = new Date()) {
  const [data, history] = await Promise.all([account.exportData(userId), consents.list(userId)])
  return { exported_at: now.toISOString(), ...data, consents: history }
}

/**
 * Deletes the account. Order matters: images first, then the user.
 * If the images fail the user is NOT deleted (the error goes up as 500), so the user can try again
 * and no image is left behind without an owner.
 */
export async function deleteMyAccount(account: AccountRepo, userId: string): Promise<void> {
  await account.removeInvoices(userId)
  await account.removeLicenses(userId)
  await account.deleteUser(userId)
}
