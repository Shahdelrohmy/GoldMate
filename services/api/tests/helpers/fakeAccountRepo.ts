import type { AccountExport, AccountRepo } from '../../src/db/account.js'

// In-memory AccountRepo. `calls` records the order of the destructive steps.
export function fakeAccountRepo(options: { failInvoices?: boolean; data?: Record<string, AccountExport> } = {}) {
  const calls: string[] = []
  const empty: AccountExport = { profile: {}, gold_records: [], zakat_state: null, zakat_payments: [] }

  const repo: AccountRepo = {
    async exportData(userId) {
      return options.data?.[userId] ?? empty
    },
    async removeInvoices(userId) {
      if (options.failInvoices) throw new Error('storage down')
      calls.push(`removeInvoices:${userId}`)
    },
    async removeLicenses(userId) {
      calls.push(`removeLicenses:${userId}`)
    },
    async deleteUser(userId) {
      calls.push(`deleteUser:${userId}`)
    },
  }

  return { repo, calls }
}
