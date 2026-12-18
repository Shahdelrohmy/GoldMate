import { describe, expect, it } from 'vitest'
import { DEMO_CUSTOMER_EMAILS, DEMO_REVIEWS, DEMO_SHOPS } from '../scripts/seed-shops-data.js'

describe('demo shops', () => {
  it('has 6 shops with unique emails and 2+ products each', () => {
    expect(DEMO_SHOPS).toHaveLength(6)
    expect(new Set(DEMO_SHOPS.map((s) => s.email)).size).toBe(6)
    for (const s of DEMO_SHOPS) expect(s.products.length).toBeGreaterThanOrEqual(2)
  })
  it('every offer is lower than the usual premium', () => {
    for (const s of DEMO_SHOPS) if (s.offer) expect(s.offer.value).toBeLessThan(s.premium.value)
  })
  it('each customer reviews a shop at most once, and every review points to a real customer and shop', () => {
    const emails = new Set(DEMO_SHOPS.map((s) => s.email))
    for (const [shop, list] of Object.entries(DEMO_REVIEWS)) {
      expect(emails.has(shop)).toBe(true)
      const who = list.map((r) => r[0])
      expect(new Set(who).size).toBe(who.length)
      for (const w of who) expect(w).toBeLessThan(DEMO_CUSTOMER_EMAILS.length)
    }
  })
})
