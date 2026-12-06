import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// F-01: sign-up creates a profile, and user A never sees user B's data.
// Runs the REAL files in supabase/migrations on an in-memory Postgres, with a small Supabase stand-in.

const A = '00000000-0000-4000-8000-00000000000a'
const B = '00000000-0000-4000-8000-00000000000b'

const migrationsDir = new URL('../../../supabase/migrations/', import.meta.url)
const db = new PGlite()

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
  for (const id of [A, B]) {
    await db.query('insert into auth.users (id) values ($1)', [id])
    await db.query(
      `insert into public.gold_records (owner_id, piece_type, karat, weight_g, price_piasters, purchased_on)
       values ($1, 'coin', 21, 8, 4000000, '2026-11-01')`,
      [id],
    )
    await db.query('insert into public.zakat_state (user_id) values ($1)', [id])
    await db.query('insert into public.zakat_payments (user_id) values ($1)', [id])
    await db.query(`insert into storage.objects (bucket_id, name) values ('invoices', $1)`, [`${id}/invoice.jpg`])
  }
}, 60_000)

afterAll(() => db.close())

describe('sign-up (on_auth_user_created)', () => {
  it('creates a profiles row with role individual', async () => {
    const { rows } = await db.query('select role, language from public.profiles where id = $1', [A])
    expect(rows).toEqual([{ role: 'individual', language: 'ar' }])
  })
})

describe('RLS: user A never sees user B', () => {
  it.each([
    ['profiles', 'id'],
    ['gold_records', 'owner_id'],
    ['zakat_state', 'user_id'],
    ['zakat_payments', 'user_id'],
  ])('%s returns only own rows', async (table, column) => {
    expect(await as(A, `select ${column} as uid from public.${table}`)).toEqual([{ uid: A }])
    expect(await as(B, `select ${column} as uid from public.${table}`)).toEqual([{ uid: B }])
    expect(await as(A, `select * from public.${table} where ${column} = $1`, [B])).toEqual([])
  })

  it('a visitor who is not signed in cannot read the tables', async () => {
    await expect(as(null, 'select * from public.gold_records')).rejects.toThrow(/permission denied/)
    await expect(as(null, 'select * from public.profiles')).rejects.toThrow(/permission denied/)
  })

  it('invoice images: only the files in the own folder', async () => {
    expect(await as(A, 'select name from storage.objects')).toEqual([{ name: `${A}/invoice.jpg` }])
    await expect(
      as(A, `insert into storage.objects (bucket_id, name) values ('invoices', $1)`, [`${B}/fake.jpg`]),
    ).rejects.toThrow(/row-level security/)
  })
})

describe('the app cannot write what only the API may write', () => {
  it.each([
    [`insert into public.gold_records (owner_id, piece_type, karat, weight_g, price_piasters, purchased_on, source)
      values ('${A}', 'bar', 24, 1, 1, '2026-11-01', 'shop_verified')`],
    [`update public.gold_records set price_piasters = 1`],
    [`delete from public.gold_records`],
  ])('gold_records: %s', async (sql) => {
    await expect(as(A, sql)).rejects.toThrow(/permission denied/)
  })

  it('a user cannot make themselves admin', async () => {
    await expect(as(A, `update public.profiles set role = 'admin' where id = $1`, [A])).rejects.toThrow(/permission denied/)
  })

  it('a user can change their language, but not another user\'s', async () => {
    await as(A, `update public.profiles set language = 'en'`)
    const { rows } = await db.query('select id, language from public.profiles order by id')
    expect(rows).toEqual([{ id: A, language: 'en' }, { id: B, language: 'ar' }])
  })

  it('a non-admin cannot change the Spread', async () => {
    await expect(
      as(A, `insert into public.app_settings (key, value) values ('default_spread_piasters_per_gram', '0')`),
    ).rejects.toThrow(/row-level security/)
  })
})

describe('the API (service_role) has the privileges it needs', () => {
  it.each(['profiles', 'gold_records', 'gold_prices', 'app_settings', 'price_ranges', 'zakat_state', 'zakat_payments'])(
    '%s: read and write',
    async (table) => {
      const { rows } = await db.query<{ ok: boolean }>(
        `select bool_and(has_table_privilege('service_role', $1, p)) as ok from unnest(array['select','insert','update','delete']) p`,
        [`public.${table}`],
      )
      expect(rows[0]?.ok).toBe(true)
    },
  )
})
