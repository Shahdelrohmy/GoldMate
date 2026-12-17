import 'dotenv/config'

// End-to-end check of the TL Week-4 work against a RUNNING API and a real Supabase project.
// Use TEST accounts only: it writes a test shop, invoices and offers. Run: npm run check:w4

const env = (name: string): string => {
  const value = process.env[name]
  if (!value) throw new Error(`Set ${name} in services/api/.env`)
  return value
}
const API = process.env['CHECK_API_URL'] || 'http://localhost:3000'
let failed = 0

// The answers are only inspected here, so they are not typed field by field.
type Answer = { status: number; body: any }

async function call(token: string, method: string, path: string, body?: unknown): Promise<Answer> {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  })
  const text = await res.text()
  return { status: res.status, body: text ? JSON.parse(text) : null }
}

function expect(name: string, answer: Answer, status: number): void {
  const ok = answer.status === status
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `: expected ${status}, got ${answer.status} ${JSON.stringify(answer.body)}`}`)
}

async function signIn(who: 'SHOP' | 'CUSTOMER' | 'ADMIN'): Promise<string> {
  const res = await fetch(`${env('SUPABASE_URL')}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: env('SUPABASE_PUBLISHABLE_KEY'), 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: env(`CHECK_${who}_EMAIL`), password: env(`CHECK_${who}_PASSWORD`) }),
  })
  const data = (await res.json()) as { access_token?: string }
  if (!data.access_token) throw new Error(`Sign in failed for the ${who} account (HTTP ${res.status})`)
  return data.access_token
}

async function main(): Promise<void> {
  const [shop, customer, admin] = [await signIn('SHOP'), await signIn('CUSTOMER'), await signIn('ADMIN')]
  const me = { shop: (await call(shop, 'GET', '/me')).body, customer: (await call(customer, 'GET', '/me')).body }
  if ((await call(admin, 'GET', '/me')).body.role !== 'admin') throw new Error('The ADMIN account is not an admin')
  if (me.shop.role === 'admin' || me.shop.id === me.customer.id) throw new Error('Use three different accounts')

  // The test shop: register it and approve it the first time.
  let mine = await call(shop, 'GET', '/shops/me')
  if (mine.status === 404) {
    mine = await call(shop, 'POST', '/shops', {
      name: 'TEST shop (check:w4)', address: 'Test address', phone: '01000000000', license_path: `${me.shop.id}/license.jpg`,
    })
    expect('register the test shop', mine, 201)
  }
  if (mine.body.status === 'pending') expect('admin approves it', await call(admin, 'POST', `/admin/shops/${mine.body.id}/approve`), 200)
  mine = await call(shop, 'GET', '/shops/me')
  if (mine.body.status !== 'approved') throw new Error(`The test shop is ${mine.body.status}, it must be approved`)

  console.log('\n-- F-20 invoice and F-10 scan')
  const piece = { piece_type: 'coin', karat: 21, weight_g: 8, price_piasters: 4_000_000 }
  expect('a customer cannot issue an invoice', await call(customer, 'POST', '/shops/me/invoices', piece), 403)
  expect('bad input is refused', await call(shop, 'POST', '/shops/me/invoices', { ...piece, karat: 22 }), 400)
  const invoice = await call(shop, 'POST', '/shops/me/invoices', piece)
  expect('the shop issues an invoice', invoice, 201)

  const scan = () => call(customer, 'POST', '/vault/redeem-qr', { token: invoice.body.token })
  const both = (await Promise.all([scan(), scan()])).sort((a, b) => a.status - b.status)
  expect('two scans at once: one succeeds', both[0]!, 201)
  expect('two scans at once: the other is refused', both[1]!, 409)
  expect('a third scan is refused', await scan(), 409)
  expect('unknown token', await call(customer, 'POST', '/vault/redeem-qr', { token: 'nope' }), 404)

  const added = both[0]!.body
  if (both[0]!.status === 201) {
    const ok = added.source === 'shop_verified' && added.shop_name === mine.body.name
    expect('the piece is shop_verified with the shop name', { status: ok ? 200 : 0, body: added }, 200)
    expect('clean up: delete the test piece', await call(customer, 'DELETE', `/vault/records/${added.id}`), 204)
  }

  console.log('\n-- expired QR (waits about 65 seconds)')
  const ttlPath = '/admin/settings/qr_token_ttl_minutes'
  const oldTtl = (await call(admin, 'GET', ttlPath)).body.value ?? 10
  expect('admin sets the QR life to 1 minute', await call(admin, 'PUT', ttlPath, { value: 1 }), 200)
  try {
    const short = await call(shop, 'POST', '/shops/me/invoices', piece)
    await new Promise((resolve) => setTimeout(resolve, 65_000))
    expect('an expired QR is refused', await call(customer, 'POST', '/vault/redeem-qr', { token: short.body.token }), 410)
  } finally {
    expect('the QR life is restored', await call(admin, 'PUT', ttlPath, { value: oldTtl }), 200)
  }

  console.log('\n-- admin settings (R1)')
  expect('a bad value is refused', await call(admin, 'PUT', '/admin/settings/low_star_weight', { value: 0 }), 400)
  expect('the rating settings are readable', await call(admin, 'GET', '/admin/settings/rating_prior_mean'), 200)

  console.log('\n-- offers (T9)')
  const premium = mine.body.premium
  if (!premium) {
    console.log('SKIPPED: the test shop has no premium yet (the endpoint is B2 work). Run this once in the Supabase SQL editor:')
    console.log(`  update public.shops set premium_type = 'per_gram', premium_value = 5000 where id = '${mine.body.id}';`)
    failed++
    return
  }
  for (const old of (await call(shop, 'GET', '/shops/me/offers')).body) await call(shop, 'DELETE', `/shops/me/offers/${old.id}`)
  const offer = { title: 'Test offer', premium_value: Math.floor(premium.value * 50) / 100, ends_at: new Date(Date.now() + 3_600_000).toISOString() }
  expect('not lower than the premium: refused', await call(shop, 'POST', '/shops/me/offers', { ...offer, premium_value: premium.value }), 400)
  const created = await call(shop, 'POST', '/shops/me/offers', offer)
  expect('start an offer', created, 201)
  expect('a second running offer is refused', await call(shop, 'POST', '/shops/me/offers', offer), 409)
  expect('a customer cannot see the offers', await call(customer, 'GET', '/shops/me/offers'), 403)
  expect('end the offer', await call(shop, 'DELETE', `/shops/me/offers/${created.body.id}`), 204)
}

main()
  .catch((error: unknown) => {
    failed++
    console.error(error instanceof Error ? error.message : error)
  })
  .finally(() => {
    console.log(failed === 0 ? '\nAll checks passed' : `\n${failed} problem(s)`)
    process.exitCode = failed === 0 ? 0 : 1
  })
