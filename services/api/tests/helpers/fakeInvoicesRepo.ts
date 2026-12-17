import { randomUUID } from 'node:crypto'
import type { InvoiceFields, InvoicesRepo, RedeemResult } from '../../src/db/invoices.js'

// In-memory InvoicesRepo. `products` maps a product id to the shop that owns it.
export function fakeInvoicesRepo(options: { products?: Record<string, string> | undefined; ttl?: unknown; redeem?: (userId: string, tokenHash: string) => Promise<RedeemResult> } = {}) {
  const rows: Array<InvoiceFields & { id: string; tenantId: string }> = []

  const repo: InvoicesRepo = {
    async redeem(userId, tokenHash) {
      return options.redeem ? options.redeem(userId, tokenHash) : { status: 'not_found' }
    },
    async ownsProduct(tenantId, productId) {
      return options.products?.[productId] === tenantId
    },
    async insert(tenantId, fields) {
      const row = { ...fields, id: randomUUID(), tenantId }
      rows.push(row)
      return { id: row.id }
    },
    async setting(key) {
      return key === 'qr_token_ttl_minutes' && options.ttl !== undefined ? options.ttl : null
    },
  }

  return { repo, rows }
}
