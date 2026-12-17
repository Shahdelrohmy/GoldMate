import { createHash, randomUUID } from 'node:crypto'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from '../src/app.js'
import { qrTtlMinutes } from '../src/domain/invoiceToken.js'
import type { TokenVerifier } from '../src/services/auth.js'
import { invoiceSchema, issueInvoice } from '../src/services/invoices.js'
import { fakeInvoicesRepo } from './helpers/fakeInvoicesRepo.js'
import { fakeShopsRepo, shopRow } from './helpers/fakeShopsRepo.js'

// F-20: POST /shops/me/invoices.

const OWNER = '00000000-0000-4000-8000-00000000000a'
const CUSTOMER = '00000000-0000-4000-8000-00000000000b'

const verifyToken: TokenVerifier = async (token) => {
  if (token === 'shop') return { id: OWNER, role: 'shop' }
  if (token === 'customer') return { id: CUSTOMER, role: 'individual' }
  return null
}

const body = { piece_type: 'coin', karat: 21, weight_g: 8, price_piasters: 4_000_000 }

function setup(options: { status?: 'approved' | 'pending' | 'suspended'; ttl?: unknown; products?: Record<string, string> } = {}) {
  const shop = shopRow(OWNER, { status: options.status ?? 'approved' })
  const shops = fakeShopsRepo([shop])
  const invoices = fakeInvoicesRepo({ ttl: options.ttl, products: options.products })
  const app = createApp({ verifyToken, shopsRepo: shops.repo, invoicesRepo: invoices.repo })
  const issue = (payload: object = body, token = 'shop') =>
    request(app).post('/shops/me/invoices').set('Authorization', `Bearer ${token}`).send(payload)
  return { shop, shops, invoices, issue }
}

describe('POST /shops/me/invoices', () => {
  it('201 returns a 32-byte token and stores only its hash', async () => {
    const { shop, invoices, issue } = setup()
    const res = await issue()

    expect(res.status).toBe(201)
    expect(Buffer.from(res.body.token, 'base64url')).toHaveLength(32)
    const [row] = invoices.rows
    expect(row).toMatchObject({ tenantId: shop.id, price_piasters: 4_000_000, making_charge_piasters: null, product_id: null })
    expect(row!.token_hash).toBe(createHash('sha256').update(res.body.token).digest('hex'))
    expect(JSON.stringify(row)).not.toContain(res.body.token)
  })

  it('gives a different token every time', async () => {
    const { issue } = setup()
    const [first, second] = [await issue(), await issue()]
    expect(first.body.token).not.toBe(second.body.token)
  })

  it.each([
    ['no setting', undefined, 10],
    ['the Admin value', 25, 25],
  ])('expiry uses %s', async (_name, ttl, minutes) => {
    const { shops, invoices } = setup({ ttl })
    const now = new Date('2026-12-17T10:00:00.000Z')
    const issued = await issueInvoice(shops.repo, invoices.repo, OWNER, invoiceSchema.parse(body), now)
    expect(issued.expires_at).toBe(new Date(now.getTime() + minutes * 60_000).toISOString())
  })

  it.each([0, 61, 2.5, '10', null])('falls back to 10 minutes for the bad setting %s', (value) => {
    expect(qrTtlMinutes(value)).toBe(10)
  })

  it('401 without a token', async () => {
    const { issue } = setup()
    expect((await issue(body, 'nobody')).status).toBe(401)
  })

  it('403 for a customer', async () => {
    const { issue, invoices } = setup()
    expect((await issue(body, 'customer')).status).toBe(403)
    expect(invoices.rows).toHaveLength(0)
  })

  it.each(['pending', 'suspended'] as const)('403 for a %s shop', async (status) => {
    const { issue, invoices } = setup({ status })
    expect((await issue()).status).toBe(403)
    expect(invoices.rows).toHaveLength(0)
  })

  it('accepts a product of my shop and refuses any other', async () => {
    const mine = randomUUID()
    const other = randomUUID()
    const shop = shopRow(OWNER, { status: 'approved' })
    const invoices = fakeInvoicesRepo({ products: { [mine]: shop.id, [other]: randomUUID() } })
    const app = createApp({ verifyToken, shopsRepo: fakeShopsRepo([shop]).repo, invoicesRepo: invoices.repo })
    const issue = (product_id: string) =>
      request(app).post('/shops/me/invoices').set('Authorization', 'Bearer shop').send({ ...body, product_id })

    expect((await issue(mine)).status).toBe(201)
    const refused = await issue(other)
    expect(refused.status).toBe(400)
    expect(refused.body.error.code).toBe('validation_failed')
    expect(invoices.rows).toHaveLength(1)
  })

  it.each([
    { ...body, karat: 22 },
    { ...body, weight_g: 0 },
    { ...body, weight_g: 1.0001 },
    { ...body, price_piasters: 10.5 },
    { ...body, making_charge_piasters: 4_000_001 },
  ])('400 for invalid input %o', async (payload) => {
    const { issue } = setup()
    expect((await issue(payload)).status).toBe(400)
  })
})
