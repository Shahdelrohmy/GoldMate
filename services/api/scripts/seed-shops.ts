import 'dotenv/config'
import type { SupabaseClient } from '@supabase/supabase-js'
import { loadEnv } from '../src/config/env.js'
import { createAdminClient } from '../src/db/supabase.js'
import { DEMO_CUSTOMER_EMAILS, DEMO_LICENSE_PATH, DEMO_REVIEWS, DEMO_SHOPS } from './seed-shops-data.js'

// Fills a DEVELOPMENT Supabase project with 6 FAKE approved shops, products, 3 offers and reviews (B3), so the Marketplace is not empty.
//   npm run seed:shops   (needs SUPABASE_URL, SUPABASE_SECRET_KEY and SEED_DEMO_PASSWORD in .env)
// Safe to run again: the demo shops are reused and their products, offer and reviews are replaced. Never run it against a real project.
// It does NOT touch price_ranges: those must come from real shop data (set them in the Admin).

function fail(what: string, error: { message: string } | null): never {
  throw new Error(`${what}: ${error?.message ?? 'unknown error'}`)
}

async function ensureUser(client: SupabaseClient, email: string, password: string): Promise<string> {
  const created = await client.auth.admin.createUser({ email, password, email_confirm: true })
  if (created.data.user) return created.data.user.id
  const list = await client.auth.admin.listUsers({ page: 1, perPage: 1000 })
  const existing = list.data.users.find((u) => u.email === email)
  if (existing) return existing.id
  return fail(`create user ${email}`, created.error)
}

async function main(): Promise<void> {
  const password = process.env['SEED_DEMO_PASSWORD'] ?? ''
  if (password.length < 8) throw new Error('Set SEED_DEMO_PASSWORD (at least 8 characters) in .env. Do not commit it.')
  const env = loadEnv()
  const client = createAdminClient(env.supabaseUrl, env.supabaseSecretKey)
  console.log(`Seeding ${new URL(env.supabaseUrl).host} with FAKE demo shops...`)

  const customerIds: string[] = []
  for (const email of DEMO_CUSTOMER_EMAILS) customerIds.push(await ensureUser(client, email, password))

  const shopIds = new Map<string, string>()
  for (const shop of DEMO_SHOPS) {
    const ownerId = await ensureUser(client, shop.email, password)
    const role = await client.from('profiles').update({ role: 'shop' }).eq('id', ownerId)
    if (role.error) fail(`set shop role ${shop.email}`, role.error)

    const row = {
      owner_id: ownerId, name: shop.name, address: shop.address, phone: shop.phone,
      latitude: shop.latitude, longitude: shop.longitude, license_path: DEMO_LICENSE_PATH,
      status: 'approved', rejection_reason: null, premium_type: shop.premium.type, premium_value: shop.premium.value,
    }
    const saved = await client.from('shops').upsert(row, { onConflict: 'owner_id' }).select('id').single()
    if (saved.error || !saved.data) fail(`save shop ${shop.name}`, saved.error)
    const shopId = saved.data.id as string
    shopIds.set(shop.email, shopId)

    // Replace products, offer and reviews so running twice never duplicates.
    for (const table of ['shop_products', 'shop_offers', 'shop_reviews'] as const) {
      const cleared = await client.from(table).delete().eq('tenant_id', shopId)
      if (cleared.error) fail(`clear ${table}`, cleared.error)
    }
    const products = await client.from('shop_products').insert(shop.products.map((p) => ({ ...p, tenant_id: shopId })))
    if (products.error) fail('insert products', products.error)

    if (shop.offer) {
      const ends = new Date(Date.now() + shop.offer.days * 24 * 60 * 60 * 1000).toISOString()
      const offer = await client.from('shop_offers').insert({
        tenant_id: shopId, title: shop.offer.title, premium_type: shop.premium.type, premium_value: shop.offer.value, ends_at: ends,
      })
      if (offer.error) fail('insert offer', offer.error)
    }

    const reviews = (DEMO_REVIEWS[shop.email] ?? []).map(([who, rating, comment, reply]) => ({
      tenant_id: shopId, user_id: customerIds[who], rating, comment,
      reply: reply ?? null, replied_at: reply ? new Date().toISOString() : null,
    }))
    if (reviews.length > 0) {
      const inserted = await client.from('shop_reviews').insert(reviews)
      if (inserted.error) fail('insert reviews', inserted.error)
    }
  }

  // Two shops waiting for the Admin, so approve / reject can be tried (they do not appear in the Marketplace).
  for (const [n, name] of [['1', 'Demo Pending Gold 1'], ['2', 'Demo Pending Gold 2']] as const) {
    const ownerId = await ensureUser(client, `demo.pending${n}@goldmate.test`, password)
    const role = await client.from('profiles').update({ role: 'shop' }).eq('id', ownerId)
    if (role.error) fail(`set shop role pending${n}`, role.error)
    const pending = await client.from('shops').upsert(
      { owner_id: ownerId, name, address: `${n} Demo Street, Cairo`, phone: '01000000000', license_path: DEMO_LICENSE_PATH, status: 'pending', rejection_reason: null },
      { onConflict: 'owner_id' },
    )
    if (pending.error) fail(`save pending shop ${name}`, pending.error)
  }

  console.log(`Done. shops: ${DEMO_SHOPS.length} | logins: demo.shop1..6@goldmate.test, demo.customer1..4@goldmate.test, demo.pending1..2@goldmate.test = waiting for approval (password = SEED_DEMO_PASSWORD)`)
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : 'Seed failed')
  process.exit(1)
})
