import { randomUUID } from 'node:crypto'
import type { ShopRow } from '../../src/db/admin.js'
import type { ShopsRepo } from '../../src/db/shops.js'

/** A shop row for tests. */
export function shopRow(ownerId: string, overrides: Partial<ShopRow> = {}): ShopRow {
  return {
    id: randomUUID(),
    owner_id: ownerId,
    name: 'Gold House',
    address: '5 Main St, Cairo',
    latitude: null,
    longitude: null,
    phone: '01012345678',
    license_path: `${ownerId}/license.jpg`,
    status: 'pending',
    rejection_reason: null,
    premium_type: null,
    premium_value: null,
    created_at: '2026-12-10T10:00:00.000Z',
    ...overrides,
  }
}

// In-memory ShopsRepo, keyed by owner (one shop per user, like the database).
export function fakeShopsRepo(initial: ShopRow[] = []) {
  const rows = new Map<string, ShopRow>(initial.map((r) => [r.owner_id, r]))

  const repo: ShopsRepo = {
    async findByOwner(ownerId) {
      return rows.get(ownerId) ?? null
    },
    async insert(ownerId, fields) {
      if (rows.has(ownerId)) return null
      const row = shopRow(ownerId, { ...fields })
      rows.set(ownerId, row)
      return row
    },
    async updateOwn(ownerId, currentStatus, changes) {
      const row = rows.get(ownerId)
      if (!row || row.status !== currentStatus) return null
      const reset = currentStatus === 'rejected' ? { status: 'pending' as const, rejection_reason: null } : {}
      const updated = { ...row, ...changes, ...reset }
      rows.set(ownerId, updated)
      return updated
    },
    async setPremium(ownerId, premium) {
      const row = rows.get(ownerId)
      if (!row || row.status !== 'approved') return null
      const updated = { ...row, premium_type: premium.type, premium_value: premium.value }
      rows.set(ownerId, updated)
      return updated
    },
  }

  return { repo, rows }
}