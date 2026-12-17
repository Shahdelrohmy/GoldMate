import { readdirSync, readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

// W4 (T4): security review, on the REAL migrations.

const USER = '00000000-0000-4000-8000-00000000000a'
const ADMIN = '00000000-0000-4000-8000-00000000000d'

const migrationsDir = new URL('../../../supabase/migrations/', import.meta.url)
const db = new PGlite()

async function as<T>(userId: string | null, sql: string): Promise<T[]> {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [userId ?? ''])
  await db.exec(`set role ${userId ? 'authenticated' : 'anon'}`)
  try {
    return (await db.query<T>(sql)).rows
  } finally {
    await db.exec('reset role')
  }
}

beforeAll(async () => {
  await db.exec(readFileSync(new URL('./rls/supabase-stub.sql', import.meta.url), 'utf8'))
  // Like Supabase: every new public function can be executed by the app roles unless a migration revokes it.
  await db.exec('alter default privileges in schema public grant execute on functions to anon, authenticated, service_role')
  for (const file of readdirSync(migrationsDir).filter((f) => f.endsWith('.sql')).sort()) {
    await db.exec(readFileSync(new URL(file, migrationsDir), 'utf8'))
  }
  for (const id of [USER, ADMIN]) await db.query('insert into auth.users (id) values ($1)', [id])
  await db.query(`update public.profiles set role = 'admin' where id = $1`, [ADMIN])
}, 60_000)

afterAll(() => db.close())

describe('roles', () => {
  it.each([
    `update public.profiles set role = 'admin'`,
    `insert into public.profiles (id, role) values (gen_random_uuid(), 'admin')`,
  ])('a user cannot give themselves a role: %s', async (sql) => {
    await expect(as(USER, sql)).rejects.toThrow(/permission denied/)
  })

  it('a new auth user still gets a profile from the trigger', async () => {
    const { rows } = await db.query('select role from public.profiles where id = $1', [USER])
    expect(rows).toEqual([{ role: 'individual' }])
  })
})

describe('functions', () => {
  it.each([
    'select public.approve_shop(gen_random_uuid())',
    `select public.redeem_invoice(gen_random_uuid(), 'x')`,
    'select public.handle_new_user()',
  ])('the app cannot call %s', async (sql) => {
    await expect(as(USER, sql)).rejects.toThrow(/permission denied/)
    await expect(as(null, sql)).rejects.toThrow(/permission denied/)
  })

  it('is_admin is not in the public schema, and anon cannot run it', async () => {
    await expect(as(USER, 'select public.is_admin()')).rejects.toThrow(/does not exist/)
    await expect(as(null, 'select private.is_admin()')).rejects.toThrow(/permission denied/)
  })

  it('every function in public has a fixed search_path', async () => {
    const { rows } = await db.query(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname in ('public', 'private')
         and not exists (select 1 from unnest(coalesce(p.proconfig, '{}')) c where c like 'search_path=%')`,
    )
    expect(rows).toEqual([])
  })
})

describe('policies that use is_admin still work', () => {
  it('the Admin writes a setting, a user cannot', async () => {
    const sql = `update public.app_settings set value = '6'::jsonb where key = 'label_tolerance_pct' returning key`
    expect(await as(USER, sql)).toEqual([])
    expect(await as(ADMIN, sql)).toEqual([{ key: 'label_tolerance_pct' }])
  })
})

describe('account deletion', () => {
  it('works for an Admin who saved a setting', async () => {
    await db.query(`update public.app_settings set updated_by = $1 where key = 'label_tolerance_pct'`, [ADMIN])
    await db.query('delete from auth.users where id = $1', [ADMIN])
    const { rows } = await db.query(`select updated_by from public.app_settings where key = 'label_tolerance_pct'`)
    expect(rows).toEqual([{ updated_by: null }])
  })
})
