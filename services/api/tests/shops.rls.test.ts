import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// F-18 to F-21: shops, catalog, invoices and the licenses bucket. Runs the REAL migrations (see rls.test.ts).

const SHOP_A = '00000000-0000-4000-8000-00000000000a'
const SHOP_B = '00000000-0000-4000-8000-00000000000b'
const CUSTOMER = '00000000-0000-4000-8000-00000000000c'
const ADMIN = '00000000-0000-4000-8000-00000000000d'

const migrationsDir = new URL('../../../supabase/migrations/', import.meta.url)
const db = new PGlite()
const shopIds: Record<string, string> = {}

/** Runs one query the way the app would: as a signed-in user (or anon), with RLS applied. */
async function as<T>(userId: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId ?? ''])
  await db.exec(`set role ${userId ? 'authenticated' : 'anon'}`)
  try {
    return (await db.query<T>(sql, params)).rows
  } finally {
    await db.exec('reset role')
  }
}

beforeAll(async () => {
  await db.exec(readFileSync(new URL('./rls/supabase-stub.sql', import.meta.url), 'utf8'))
  for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(new URL(file, migrationsDir), 'utf8'))
  }
  for (const id of [SHOP_A, SHOP_B, CUSTOMER, ADMIN]) {
    await db.query('insert into auth.users (id) values ($1)', [id])
  }
  await db.query(`update public.profiles set role = 'admin' where id = $1`, [ADMIN])

  for (const owner of [SHOP_A, SHOP_B]) {
    const { rows } = await db.query<{ id: string }>(
      `insert into public.shops (owner_id, name, address, phone, license_path)
       values ($1, 'Test shop', 'Test address', '0100', $2) returning id`,
      [owner, `${owner}/license.jpg`],
    )
    const id = rows[0]!.id
    shopIds[owner] = id
    await db.query(`insert into public.shop_products (tenant_id, name, piece_type, karat, weight_g) values ($1, 'Coin', 'coin', 21, 8)`, [id])
    await db.query(
      `insert into public.shop_invoices (tenant_id, piece_type, karat, weight_g, price_piasters, token_hash, expires_at)
       values ($1, 'coin', 21, 8, 100, $2, now())`,
      [id, `hash-${owner}`],
    )
    await db.query(`insert into storage.objects (bucket_id, name) values ('licenses', $1)`, [`${owner}/license.jpg`])
  }
}, 60_000)

afterAll(() => db.close())

describe('shops: RLS', () => {
  it.each(['shop_products', 'shop_invoices'])('%s: each shop sees only its own rows, the Admin sees all', async (table) => {
    const sql = `select tenant_id from public.${table}`
    expect(await as(SHOP_A, sql)).toEqual([{ tenant_id: shopIds[SHOP_A] }])
    expect(await as(SHOP_B, sql)).toEqual([{ tenant_id: shopIds[SHOP_B] }])
    expect(await as(CUSTOMER, sql)).toEqual([])
    expect(await as(ADMIN, sql)).toHaveLength(2)
  })

  it('shops: owner sees own, customer sees none, Admin sees all', async () => {
    const sql = 'select owner_id from public.shops'
    expect(await as(SHOP_A, sql)).toEqual([{ owner_id: SHOP_A }])
    expect(await as(CUSTOMER, sql)).toEqual([])
    expect(await as(ADMIN, sql)).toHaveLength(2)
  })

  it.each(['shops', 'shop_products', 'shop_invoices'])('%s: no access without signing in', async (table) => {
    await expect(as(null, `select * from public.${table}`)).rejects.toThrow(/permission denied/)
  })

  it.each([
    `update public.shops set status = 'approved'`,
    `delete from public.shop_products`,
    `update public.shop_invoices set used_at = null`,
  ])('the app cannot write: %s', async (sql) => {
    await expect(as(SHOP_A, sql)).rejects.toThrow(/permission denied/)
  })
})

describe('licenses bucket', () => {
  const sql = `select name from storage.objects where bucket_id = 'licenses'`

  it('a customer sees no license, a shop sees its own, the Admin sees all', async () => {
    expect(await as(CUSTOMER, sql)).toEqual([])
    expect(await as(SHOP_A, sql)).toEqual([{ name: `${SHOP_A}/license.jpg` }])
    expect(await as(ADMIN, sql)).toHaveLength(2)
  })

  it('nobody can upload into another user folder', async () => {
    await expect(
      as(CUSTOMER, `insert into storage.objects (bucket_id, name) values ('licenses', $1)`, [`${SHOP_A}/x.jpg`]),
    ).rejects.toThrow(/row-level security/)
  })
})

describe('approve_shop', () => {
  it('the app cannot call it', async () => {
    await expect(as(SHOP_A, 'select public.approve_shop($1)', [shopIds[SHOP_A]])).rejects.toThrow(/permission denied/)
  })

  it('the API approves a pending shop once and the owner becomes role shop', async () => {
    await db.exec('set role service_role')
    const first = await db.query<{ ok: boolean }>('select public.approve_shop($1) as ok', [shopIds[SHOP_A]])
    const second = await db.query<{ ok: boolean }>('select public.approve_shop($1) as ok', [shopIds[SHOP_A]])
    await db.exec('reset role')

    expect([first.rows[0]?.ok, second.rows[0]?.ok]).toEqual([true, false])
    const { rows } = await db.query<{ role: string }>('select role from public.profiles where id = $1', [SHOP_A])
    expect(rows).toEqual([{ role: 'shop' }])
  })

  it('an approved license cannot be deleted from the app, a pending one can', async () => {
    const remove = `delete from storage.objects where bucket_id = 'licenses' returning name`
    expect(await as(SHOP_A, remove)).toEqual([])
    expect(await as(SHOP_B, remove)).toEqual([{ name: `${SHOP_B}/license.jpg` }])
  })
})

describe('account deletion', () => {
  it('removes the shop and its data', async () => {
    await db.query('delete from auth.users where id = $1', [SHOP_B])

    for (const table of ['shop_products', 'shop_invoices']) {
      const { rows } = await db.query(`select * from public.${table} where tenant_id = $1`, [shopIds[SHOP_B]])
      expect(rows).toEqual([])
    }
  })
})
