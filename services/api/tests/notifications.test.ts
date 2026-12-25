import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import type { NotificationKind, NotificationRow, NotificationsRepo, PricePoint } from '../src/db/notifications.js'
import { decide, detectPriceAnomaly, impactPiasters, percentChanges } from '../src/domain/alerts.js'
import type { TokenVerifier } from '../src/services/auth.js'
import { listNotifications } from '../src/services/notifications.js'

// AI-02: anomaly detection on past prices (Z-score). No prediction, no advice.

describe('alerts domain', () => {
  const calm = [100, 101, 100, 101, 100, 101, 100, 101, 100, 101]

  it('computes step changes in percent', () => {
    expect(percentChanges([100, 110, 99])).toEqual([10, -10])
  })
  it('needs enough history', () => {
    expect(detectPriceAnomaly([100, 101, 102, 150], 2)).toBeNull()
  })
  it('ignores a normal move and a perfectly flat history', () => {
    expect(detectPriceAnomaly([...calm, 100], 2)).toBeNull()
    expect(detectPriceAnomaly(Array(12).fill(100), 2)).toBeNull()
  })
  it('flags a spike and a drop with their direction', () => {
    expect(detectPriceAnomaly([...calm, 110], 2)?.kind).toBe('price_spike')
    expect(detectPriceAnomaly([...calm, 90], 2)?.kind).toBe('price_drop')
  })
  it('caps alerts per day and computes the money impact', () => {
    expect(decide(2, 3)).toBe('instant')
    expect(decide(3, 3)).toBe('ignore')
    expect(impactPiasters(10, 600_000, 612_000)).toBe(120_000)
  })
})

function setup(opts: { holdings: boolean; spike: boolean }) {
  const store: (NotificationRow & { user: string; key: string })[] = []
  const settings: Record<string, number> = { alert_z_threshold: 2, alert_daily_cap: 3 }
  const now = new Date('2026-12-25T12:00:00Z')
  const prices: PricePoint[] = []
  for (let i = 0; i < 14; i++) {
    const day = new Date(now.getTime() - (13 - i) * 86_400_000).toISOString()
    const bump = opts.spike && i === 13 ? 1.1 : 1
    prices.push({ at: day, ounceUsd: (2000 + (i % 2) * 10) * bump, usdEgp: 50 })
  }
  const repo: NotificationsRepo = {
    prices: async () => prices,
    holdings: async () => (opts.holdings ? [{ weight_g: 8, karat: 21 }] : []),
    async insert(user, kind: NotificationKind, data, key) {
      if (store.some((n) => n.user === user && n.key === key)) return false
      store.push({ id: `n${store.length}`, user, key, kind, data, created_at: new Date().toISOString(), read_at: null })
      return true
    },
    countSince: async (user, kinds) => store.filter((n) => n.user === user && kinds.includes(n.kind)).length,
    list: async (user) => store.filter((n) => n.user === user),
    async markRead(user, id, at) {
      for (const n of store) if (n.user === user && (!id || n.id === id)) n.read_at ??= at
    },
    setting: async (k) => settings[k] ?? null,
  }
  return { repo, store, now }
}

describe('notifications service', () => {
  it('stores one alert with numbers only, and not twice for the same price update', async () => {
    const { repo, store, now } = setup({ holdings: true, spike: true })
    await listNotifications(repo, 'u1', now)
    const again = await listNotifications(repo, 'u1', now)
    expect(store).toHaveLength(1)
    expect(again.unread_count).toBe(1)
    const alert = store[0]!
    expect(alert.kind).toBe('price_spike')
    expect(Object.keys(alert.data).sort()).toEqual(['change_pct', 'gram_24k_piasters', 'impact_piasters', 'pure_grams', 'z'])
    expect(alert.data['impact_piasters'] as number).toBeGreaterThan(0)
  })
  it('sends nothing to a user with an empty Vault, or when the price is calm', async () => {
    const empty = setup({ holdings: false, spike: true })
    await listNotifications(empty.repo, 'u1', empty.now)
    expect(empty.store).toHaveLength(0)
    const calm = setup({ holdings: true, spike: false })
    await listNotifications(calm.repo, 'u1', calm.now)
    expect(calm.store).toHaveLength(0)
  })
})

describe('notifications routes', () => {
  const verifyToken: TokenVerifier = async (t) => (t === 'u1' || t === 'u2' ? { id: t, role: 'individual' as const } : null)

  it('needs a login, lists my alerts and marks them read, never another user\'s', async () => {
    const { repo, now } = setup({ holdings: true, spike: true })
    const app = createApp({ verifyToken, notificationsRepo: repo })
    await request(app).get('/notifications').expect(401)
    // Real clock in the route: the fake prices end on a fixed date, so seed through the service first.
    await listNotifications(repo, 'u1', now)
    const mine = await request(app).get('/notifications').set('Authorization', 'Bearer u1').expect(200)
    expect(mine.body.items.length).toBeGreaterThanOrEqual(1)
    const other = await request(app).get('/notifications').set('Authorization', 'Bearer u2').expect(200)
    expect(other.body.items.every((i: { id: string }) => !mine.body.items.some((m: { id: string }) => m.id === i.id))).toBe(true)
    await request(app).post('/notifications/read').set('Authorization', 'Bearer u1').send({}).expect(200)
    const after = await request(app).get('/notifications').set('Authorization', 'Bearer u1').expect(200)
    expect(after.body.unread_count).toBe(0)
    await request(app).post('/notifications/read').set('Authorization', 'Bearer u1').send({ id: 'nope' }).expect(400)
  })
})
