import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import type { AdminStatsRepo, StatsCounts } from '../src/db/adminStats.js'
import { invoiceStats, lastCairoDays } from '../src/domain/adminStats.js'
import type { DashboardInvoice } from '../src/domain/dashboard.js'
import type { AuthUser, TokenVerifier } from '../src/services/auth.js'

// "Now" is 2026-12-19 10:00 in Cairo (UTC+2, no summer time in December).
const NOW = new Date('2026-12-19T08:00:00.000Z')

function invoice(id: string, over: Partial<DashboardInvoice>): DashboardInvoice {
  return {
    id, piece_type: 'bar', karat: 24, weight_g: 10, price_piasters: 100_000, product_id: null,
    created_at: '2026-12-18T08:00:00.000Z', expires_at: '2026-12-18T08:10:00.000Z', used_at: null, ...over,
  }
}

describe('lastCairoDays', () => {
  it('returns the last days oldest first, ending today', () => {
    expect(lastCairoDays(NOW, 3)).toEqual(['2026-12-17', '2026-12-18', '2026-12-19'])
  })
  it('uses the Cairo day, not the UTC day (22:30 UTC is already tomorrow in Cairo)', () => {
    expect(lastCairoDays(new Date('2026-12-19T22:30:00.000Z'), 2)).toEqual(['2026-12-19', '2026-12-20'])
  })
})

describe('invoiceStats', () => {
  const invoices = [
    invoice('a', { used_at: '2026-12-19T07:00:00.000Z', weight_g: 10.5, price_piasters: 200_000 }), // redeemed today
    invoice('b', { used_at: '2026-12-18T21:30:00.000Z', weight_g: 5.25, price_piasters: 50_000 }), // 23:30 Cairo on the 18th: still the 18th
    invoice('c', { used_at: '2026-12-18T22:30:00.000Z', price_piasters: 70_000 }), // 00:30 Cairo on the 19th: counts today
    invoice('d', { used_at: '2026-11-01T08:00:00.000Z', price_piasters: 10_000 }), // redeemed long ago: in the totals, not in the 14 days
    invoice('e', { expires_at: '2026-12-19T08:05:00.000Z' }), // pending
    invoice('f', {}), // expired
  ]
  const stats = invoiceStats(invoices, NOW)

  it('counts every status', () => {
    expect(stats.invoices).toEqual({ issued: 6, redeemed: 4, pending: 1, expired: 1 })
  })
  it('sums the money and weight of redeemed invoices only', () => {
    expect(stats.sales).toEqual({ count: 4, weight_g: 35.75, amount_piasters: 330_000 })
  })
  it('groups sales by Cairo day, zeros included, 14 days', () => {
    expect(stats.sales_by_day).toHaveLength(14)
    expect(stats.sales_by_day.at(-1)).toEqual({ day: '2026-12-19', count: 2, amount_piasters: 270_000 })
    expect(stats.sales_by_day.at(-2)).toEqual({ day: '2026-12-18', count: 1, amount_piasters: 50_000 })
    expect(stats.sales_by_day[0]).toEqual({ day: '2026-12-06', count: 0, amount_piasters: 0 })
  })
  it('works with no invoices', () => {
    const empty = invoiceStats([], NOW)
    expect(empty.sales).toEqual({ count: 0, weight_g: 0, amount_piasters: 0 })
    expect(empty.sales_by_day.every((d) => d.count === 0)).toBe(true)
  })
})

describe('GET /admin/stats', () => {
  const users: Record<string, AuthUser> = {
    individual: { id: 'u1', role: 'individual' },
    shop: { id: 'u2', role: 'shop' },
    admin: { id: 'u3', role: 'admin' },
  }
  const verifyToken: TokenVerifier = async (token) => users[token] ?? null
  const counts: StatsCounts = {
    users: { individuals: 5, shops: 2, admins: 1, new_last_7_days: 3 },
    shops: { pending: 1, approved: 2, rejected: 0, suspended: 0 },
    products: 7, vault_records: 11, reviews: 4,
  }
  const calls: string[] = []
  const repo: AdminStatsRepo = {
    async counts(since) {
      calls.push(since)
      return counts
    },
    invoices: async () => [invoice('a', { used_at: '2026-12-19T07:00:00.000Z', price_piasters: 200_000 })],
  }
  const app = createApp({ verifyToken, adminStatsRepo: repo })

  it('is admin only', async () => {
    expect((await request(app).get('/admin/stats')).status).toBe(401)
    expect((await request(app).get('/admin/stats').set('Authorization', 'Bearer individual')).status).toBe(403)
    expect((await request(app).get('/admin/stats').set('Authorization', 'Bearer shop')).status).toBe(403)
    expect(calls).toHaveLength(0)
  })

  it('returns counts and sales, and no personal data', async () => {
    const res = await request(app).get('/admin/stats').set('Authorization', 'Bearer admin')
    expect(res.status).toBe(200)
    expect(res.body.users).toEqual({ total: 8, individuals: 5, shops: 2, admins: 1, new_last_7_days: 3 })
    expect(res.body.shops).toEqual(counts.shops)
    expect(res.body.catalog).toEqual({ products: 7, vault_records: 11, reviews: 4 })
    expect(res.body.sales.count).toBe(1)
    expect(res.body.sales.amount_piasters).toBe(200_000)
    expect(res.body.sales_by_day).toHaveLength(14)
    expect(JSON.stringify(res.body)).not.toMatch(/email|token|used_by|owner/)
  })
})
