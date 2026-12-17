import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// R1 (F-23): shop_reviews table, its RLS and the rating settings, on the REAL migrations.

const OWNER_A = '00000000-0000-4000-8000-00000000000a'
const OWNER_B = '00000000-0000-4000-8000-00000000000b'
const AUTHOR = '00000000-0000-4000-8000-00000000000c'
const OTHER = '00000000-0000-4000-8000-00000000000d'
const ADMIN = '00000000-0000-4000-8000-00000000000e'

const migrationsDir = new URL('../../../supabase/migrations/', import.meta.url)
const db = new PGlite()
let shopA = ''

async function as<T>(userId: string | null, sql: string, params: unknown[] = []): Promise<T[]> {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId ?? ''])
  await db.exec(`set role ${userId ? 'authenticated' : 'anon'}`)
  try {
    return (await db.query<T>(sql, params)).rows
  } finally {
    await db.exec('reset role')
  }
}

const review = (userId: string, rating: number) =>
  db.query('insert into public.shop_reviews (tenant_id, user_id, rating) values ($1, $2, $3)', [shopA, userId, rating])

beforeAll(async () => {
  await db.exec(readFileSync(new URL('./rls/supabase-stub.sql', import.meta.url), 'utf8'))
  for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(new URL(file, migrationsDir), 'utf8'))
  }
  for (const id of [OWNER_A, OWNER_B, AUTHOR, OTHER, ADMIN]) await db.query('insert into auth.users (id) values ($1)', [id])
  await db.query(`update public.profiles set role = 'admin' where id = $1`, [ADMIN])
  for (const owner of [OWNER_A, OWNER_B]) {
    const { rows } = await db.query<{ id: string }>(
      `insert into public.shops (owner_id, name, address, phone, license_path) values ($1, 'S', 'A', '0100', 'x') returning id`,
      [owner],
    )
    if (owner === OWNER_A) shopA = rows[0]!.id
  }
  await review(AUTHOR, 4)
}, 60_000)

afterAll(() => db.close())

describe('shop_reviews', () => {
  const sql = 'select rating from public.shop_reviews'

  it('is read only by its author, the reviewed shop and the Admin', async () => {
    for (const user of [AUTHOR, OWNER_A, ADMIN]) expect(await as(user, sql)).toEqual([{ rating: 4 }])
    for (const user of [OTHER, OWNER_B]) expect(await as(user, sql)).toEqual([])
    await expect(as(null, sql)).rejects.toThrow(/permission denied/)
  })

  it.each([
    'update public.shop_reviews set rating = 5',
    'delete from public.shop_reviews',
  ])('the app cannot write: %s', async (write) => {
    await expect(as(AUTHOR, write)).rejects.toThrow(/permission denied/)
    await expect(as(OWNER_A, write)).rejects.toThrow(/permission denied/)
  })

  it('allows one review per user per shop, rating 1 to 5', async () => {
    await expect(review(AUTHOR, 5)).rejects.toThrow(/unique/)
    await expect(review(OTHER, 6)).rejects.toThrow(/check/)
  })

  it('seeds the plan values of the rating and marketplace settings', async () => {
    const { rows } = await db.query(
      `select key, value from public.app_settings
       where key in ('rating_prior_mean','rating_prior_weight','low_star_weight','deal_threshold_pct','label_tolerance_pct')
       order by key`,
    )
    expect(rows).toEqual([
      { key: 'deal_threshold_pct', value: 10 },
      { key: 'label_tolerance_pct', value: 5 },
      { key: 'low_star_weight', value: 2 },
      { key: 'rating_prior_mean', value: 3.5 },
      { key: 'rating_prior_weight', value: 5 },
    ])
  })

  it('is deleted with the account of its author', async () => {
    await db.query('delete from auth.users where id = $1', [AUTHOR])
    expect((await db.query('select 1 from public.shop_reviews')).rows).toEqual([])
  })
})
