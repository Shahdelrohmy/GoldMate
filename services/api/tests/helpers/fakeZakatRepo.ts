import type { ZakatRepo } from '../../src/db/zakat.js'

// In-memory ZakatRepo. `writes` lists every saveHawlStart call, so tests can check what was (not) written.
export function fakeZakatRepo(initial: Record<string, string | null> = {}) {
  const rows = new Map<string, string | null>(Object.entries(initial))
  const writes: Array<{ userId: string; hawlStartOn: string | null }> = []

  const repo: ZakatRepo = {
    async getHawl(userId) {
      return rows.has(userId) ? { hawlStartOn: rows.get(userId) ?? null } : null
    },
    async saveHawlStart(userId, hawlStartOn) {
      rows.set(userId, hawlStartOn)
      writes.push({ userId, hawlStartOn })
    },
  }

  return { repo, writes, rows }
}