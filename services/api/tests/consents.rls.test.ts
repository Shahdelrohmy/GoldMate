import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// F-05: the consents table. Runs the REAL files in supabase/migrations on an in-memory Postgres (see rls.test.ts).

const A = '00000000-0000-4000-8000-00000000000a'
const B = '00000000-0000-4000-8000-00000000000b'
const C = '00000000-0000-4000-8000-00000000000c'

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
      `insert into public.consents (user_id, consent_type, granted, policy_version) values ($1, 'privacy', true, 'DEMO-1')`,
      [id],
    )
  }
}, 60_000)

afterAll(() => db.close())

describe('consents: RLS', () => {
  it('user A and user B each see only their own rows', async () => {
    expect(await as(A, 'select user_id as uid from public.consents')).toEqual([{ uid: A }])
    expect(await as(B, 'select user_id as uid from public.consents')).toEqual([{ uid: B }])
    expect(await as(A, 'select * from public.consents where user_id = $1', [B])).toEqual([])
  })

  it('a visitor who is not signed in cannot read it', async () => {
    await expect(as(null, 'select * from public.consents')).rejects.toThrow(/permission denied/)
  })

  it.each([
    [`insert into public.consents (user_id, consent_type, granted, policy_version) values ('${A}', 'activity_tracking', true, 'x')`],
    [`update public.consents set granted = false`],
    [`delete from public.consents`],
  ])('the app cannot write it: %s', async (sql) => {
    await expect(as(A, sql)).rejects.toThrow(/permission denied/)
  })
})

describe('consents: the API (service_role)', () => {
  it.each([
    ['select', true],
    ['insert', true],
    ['update', false],
    ['delete', false],
  ])('%s: %s (append-only)', async (privilege, allowed) => {
    const { rows } = await db.query<{ ok: boolean }>(`select has_table_privilege('service_role', 'public.consents', $1) as ok`, [privilege])

    expect(rows[0]?.ok).toBe(allowed)
  })
})

describe('consents: data rules', () => {
  it('only the two known consent types are accepted', async () => {
    await expect(
      db.query(`insert into public.consents (user_id, consent_type, granted, policy_version) values ($1, 'marketing', true, 'x')`, [A]),
    ).rejects.toThrow(/check constraint/)
  })

  it('a row needs its policy version', async () => {
    await expect(
      db.query(`insert into public.consents (user_id, consent_type, granted) values ($1, 'privacy', true)`, [A]),
    ).rejects.toThrow(/not-null/)
  })

  it('the current policy version is a setting, not hard-coded', async () => {
    const { rows } = await db.query<{ value: unknown }>(`select value from public.app_settings where key = 'consent_policy_version'`)

    expect(typeof rows[0]?.value).toBe('string')
  })

  it('deleting the auth user removes the consents too (delete account)', async () => {
    await db.query('insert into auth.users (id) values ($1)', [C])
    await db.query(`insert into public.consents (user_id, consent_type, granted, policy_version) values ($1, 'privacy', true, 'DEMO-1')`, [C])

    await db.query('delete from auth.users where id = $1', [C])

    const { rows } = await db.query('select * from public.consents where user_id = $1', [C])
    expect(rows).toEqual([])
  })
})