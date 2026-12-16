import type { ZakatRepo } from '../../src/db/zakat.js'

export type FakePayment = { userId: string; paidOn: string; amountPiasters: number }

// In-memory ZakatRepo. `writes` lists every saveHawlStart call, so tests can check what was (not) written.
// `payments` lists every payment (the optional 2nd argument adds payments that already exist).
export function fakeZakatRepo(initial: Record<string, string | null> = {}, existingPayments: FakePayment[] = []) {
  const rows = new Map<string, string | null>(Object.entries(initial))
  const writes: Array<{ userId: string; hawlStartOn: string | null }> = []
  const payments: FakePayment[] = [...existingPayments]

  const repo: ZakatRepo = {
    async getHawl(userId) {
      return rows.has(userId) ? { hawlStartOn: rows.get(userId) ?? null } : null
    },
    async saveHawlStart(userId, hawlStartOn) {
      rows.set(userId, hawlStartOn)
      writes.push({ userId, hawlStartOn })
    },
    async addPayment(userId, paidOn, amountPiasters) {
      payments.push({ userId, paidOn, amountPiasters })
    },
    async lastPaidOn(userId) {
      const dates = payments.filter((p) => p.userId === userId).map((p) => p.paidOn)
      return dates.length > 0 ? dates.sort().at(-1)! : null
    },
    async listActiveHawls() {
      return [...rows.entries()]
        .filter((entry): entry is [string, string] => entry[1] !== null)
        .map(([userId, hawlStartOn]) => ({ userId, hawlStartOn }))
    },
  }

  return { repo, writes, rows, payments }
}