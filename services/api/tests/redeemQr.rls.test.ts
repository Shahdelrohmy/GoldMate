import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// F-10: redeem_invoice and shop_invoices.product_id on the REAL migrations.
// PGlite runs one query at a time, so the two-requests-at-once case must also be tried on the real project.

const OWNER = '00000000-0000-4000-8000-00000000000a'
const CUSTOMER = '00000000-0000-4000-8000-00000000000c'
const OTHER = '00000000-0000-4000-8000-00000000000d'

const migrationsDir = new URL('../../../supabase/migrations/', import.meta.url)
const db = new PGlite()
let shopId = ''

/** Runs one query with a database role, the way the API (service_role) or the app would. */
async function asRole<T>(role: string, sql: string, params: unknown[] = []): Promise<T[]> {
  await db.exec(`set role ${role}`)
  try {
    return (await db.query<T>(sql, params)).rows
  } finally {
    await db.exec('reset role')
  }
}

async function redeem(userId: string, hash: string) {
  const rows = await asRole<{ r: { status: string; record_id?: string } }>(
    'service_role',
    'select public.redeem_invoice($1, $2) as r',
    [userId, hash],
  )
  return rows[0]!.r
}

async function addInvoice(hash: string, expiresIn: string): Promise<void> {
  await db.query(
    `insert into public.shop_invoices (tenant_id, piece_type, karat, weight_g, price_piasters, making_charge_piasters, token_hash, expires_at)
     values ($1, 'coin', 21, 8.000, 4000000, 1000, $2, now() + $3::interval)`,
    [shopId, hash, expiresIn],
  )
}

const piecesOf = async (userId: string) =>
  (await db.query('select source, shop_name, weight_g, price_piasters from public.gold_records where owner_id = $1', [userId])).rows

beforeAll(async () => {
  await db.exec(readFileSync(new URL('./rls/supabase-stub.sql', import.meta.url), 'utf8'))
  for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(new URL(file, migrationsDir), 'utf8'))
  }
  for (const id of [OWNER, CUSTOMER, OTHER]) await db.query('insert into auth.users (id) values ($1)', [id])
  const { rows } = await db.query<{ id: string }>(
    `insert into public.shops (owner_id, name, address, phone, license_path, status)
     values ($1, 'Gold House', 'Cairo', '0100', 'x', 'approved') returning id`,
    [OWNER],
  )
  shopId = rows[0]!.id
}, 60_000)

afterAll(() => db.close())

describe('redeem_invoice', () => {
  it('adds one shop_verified piece, then refuses the same token', async () => {
    await addInvoice('h1', '10 minutes')

    expect((await redeem(CUSTOMER, 'h1')).status).toBe('ok')
    expect((await redeem(CUSTOMER, 'h1')).status).toBe('used')
    expect((await redeem(OTHER, 'h1')).status).toBe('used')

    const pieces = await piecesOf(CUSTOMER)
    expect(pieces).toHaveLength(1)
    expect(pieces[0]).toMatchObject({ source: 'shop_verified', shop_name: 'Gold House' })
    expect(await piecesOf(OTHER)).toEqual([])
  })

  it('refuses an expired token and an unknown one', async () => {
    await addInvoice('h2', '-1 second')
    expect((await redeem(OTHER, 'h2')).status).toBe('expired')
    expect((await redeem(OTHER, 'nope')).status).toBe('not_found')
    expect(await piecesOf(OTHER)).toEqual([])
  })

  it('the app cannot call it', async () => {
    await expect(asRole('authenticated', 'select public.redeem_invoice($1, $2)', [CUSTOMER, 'h1'])).rejects.toThrow(
      /permission denied/,
    )
  })

  it('deleting a product keeps its invoice', async () => {
    const { rows } = await db.query<{ id: string }>(
      `insert into public.shop_products (tenant_id, name, piece_type, karat, weight_g) values ($1, 'Coin', 'coin', 21, 8) returning id`,
      [shopId],
    )
    await addInvoice('h3', '10 minutes')
    await db.query(`update public.shop_invoices set product_id = $1 where token_hash = 'h3'`, [rows[0]!.id])
    await db.query('delete from public.shop_products where id = $1', [rows[0]!.id])

    const invoice = await db.query(`select product_id from public.shop_invoices where token_hash = 'h3'`)
    expect(invoice.rows).toEqual([{ product_id: null }])
  })
})
