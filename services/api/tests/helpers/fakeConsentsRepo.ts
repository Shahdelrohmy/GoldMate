import type { ConsentRow, ConsentsRepo } from '../../src/db/consents.js'

// In-memory ConsentsRepo. `rows` lists every appended row, so tests can check what was (not) stored.
// `policyVersion` is what app_settings answers for consent_policy_version (default 'DEMO-1').
export function fakeConsentsRepo(options: { policyVersion?: unknown } = {}) {
  const rows: Array<ConsentRow & { userId: string }> = []
  let clock = 0

  const repo: ConsentsRepo = {
    async list(userId) {
      return rows.filter((r) => r.userId === userId).map(({ userId: _, ...row }) => row)
    },
    async add(userId, fields) {
      clock += 1000
      const row = { ...fields, userId, created_at: new Date(Date.UTC(2026, 11, 6, 10, 0, 0) + clock).toISOString() }
      rows.push(row)
      const { userId: _, ...stored } = row
      return stored
    },
    async setting(key) {
      if (key !== 'consent_policy_version') return null
      return 'policyVersion' in options ? options.policyVersion : 'DEMO-1'
    },
  }

  return { repo, rows }
}