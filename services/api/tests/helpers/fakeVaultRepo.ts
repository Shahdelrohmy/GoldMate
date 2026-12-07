import { randomUUID } from 'node:crypto'
import type { GoldRecord, VaultRepo } from '../../src/db/vault.js'
import type { TokenVerifier } from '../../src/services/auth.js'

// In-memory VaultRepo: the HTTP tests need no Supabase.
export const USER_A = '00000000-0000-4000-8000-00000000000a'
export const USER_B = '00000000-0000-4000-8000-00000000000b'

export const verifyToken: TokenVerifier = async (token) => {
  if (token === 'a') return { id: USER_A, role: 'individual' }
  if (token === 'b') return { id: USER_B, role: 'individual' }
  return null
}

export function fakeVaultRepo(
  options: { price?: { ounceUsd: number; usdEgp: number } | null; spread?: unknown; removedInvoices?: string[]; storageFails?: boolean } = {},
): VaultRepo {
  const rows: (GoldRecord & { ownerId: string })[] = []
  const strip = ({ ownerId: _, ...record }: GoldRecord & { ownerId: string }): GoldRecord => record
  const indexOf = (ownerId: string, id: string) => rows.findIndex((r) => r.ownerId === ownerId && r.id === id)

  return {
    async list(ownerId) {
      return rows.filter((r) => r.ownerId === ownerId).sort((x, y) => y.purchased_on.localeCompare(x.purchased_on)).map(strip)
    },
    async find(ownerId, id) {
      const row = rows[indexOf(ownerId, id)]
      return row ? strip(row) : null
    },
    async insert(ownerId, fields) {
      const row = { ...fields, ownerId, id: randomUUID(), source: 'manual' as const, created_at: new Date().toISOString() }
      rows.push(row)
      return strip(row)
    },
    async update(ownerId, id, changes) {
      const i = indexOf(ownerId, id)
      const row = rows[i]
      if (!row) return null
      const next = { ...row, ...changes }
      rows[i] = next
      return strip(next)
    },
    async remove(ownerId, id) {
      const i = indexOf(ownerId, id)
      const [row] = i < 0 ? [] : rows.splice(i, 1)
      return row ? strip(row) : null
    },
    async removeInvoice(path) {
      if (options.storageFails) throw new Error('storage down')
      options.removedInvoices?.push(path)
    },
    async latestPrice() {
      return options.price ?? null
    },
    async setting(key: string) {
      // Only the Spread is faked here. Every other setting (e.g. the local market premium) answers "no row".
      return key === 'default_spread_piasters_per_gram' ? (options.spread ?? null) : null
    },
  }
}
