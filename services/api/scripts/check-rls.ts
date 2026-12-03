import 'dotenv/config'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { loadEnv } from '../src/config/env.js'
import { createAdminClient } from '../src/db/supabase.js'

// F-01 check on the REAL development project: creates two temporary users, verifies sign-up and RLS, deletes them.
//   npm run check:rls     (also needs SUPABASE_PUBLISHABLE_KEY, the same public key the mobile app uses)

async function main(): Promise<void> {
  const env = loadEnv()
  const publicKey = process.env['SUPABASE_PUBLISHABLE_KEY'] ?? ''
  if (!publicKey) throw new Error('Set SUPABASE_PUBLISHABLE_KEY in .env')

  const admin = createAdminClient(env.supabaseUrl, env.supabaseSecretKey)
  const password = randomUUID()
  const created: string[] = []
  let failed = 0
  const check = (name: string, ok: boolean) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`)
    if (!ok) failed++
  }

  async function newUser() {
    const email = `rls-check-${randomUUID()}@goldmate.test`
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
    if (error || !data.user) throw new Error(`create user: ${error?.message}`)
    created.push(data.user.id)
    const client = createClient(env.supabaseUrl, publicKey, { auth: { persistSession: false, autoRefreshToken: false } })
    const signIn = await client.auth.signInWithPassword({ email, password })
    if (signIn.error) throw new Error(`sign in: ${signIn.error.message}`)
    return { id: data.user.id, client }
  }

  try {
    const a = await newUser()
    const b = await newUser()

    const profile = await a.client.from('profiles').select('id, role')
    check('sign-up created a profile with role individual', profile.data?.length === 1 && profile.data[0]?.role === 'individual')

    const record = { owner_id: b.id, piece_type: 'coin', karat: 21, weight_g: 8, price_piasters: 1, purchased_on: '2026-01-01' }
    const inserted = await admin.from('gold_records').insert(record)
    if (inserted.error) throw new Error(`insert record: ${inserted.error.message}`)

    const own = await b.client.from('gold_records').select('id')
    check('user B sees their own piece', own.data?.length === 1)
    const other = await a.client.from('gold_records').select('id')
    check('user A does not see the piece of user B', other.error === null && other.data.length === 0)
    const otherProfile = await a.client.from('profiles').select('id').eq('id', b.id)
    check('user A does not see the profile of user B', otherProfile.error === null && otherProfile.data.length === 0)
    const write = await a.client.from('gold_records').insert({ ...record, owner_id: a.id })
    check('the app cannot write gold_records directly', write.error !== null)
    const promote = await a.client.from('profiles').update({ role: 'admin' }).eq('id', a.id)
    check('a user cannot make themselves admin', promote.error !== null)
  } finally {
    for (const id of created) {
      const { error } = await admin.auth.admin.deleteUser(id)
      if (error) console.error(`Could not delete temporary user ${id}: ${error.message}`)
    }
  }
  if (failed > 0) throw new Error(`${failed} check(s) failed`)
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : 'RLS check failed')
  process.exit(1)
})
