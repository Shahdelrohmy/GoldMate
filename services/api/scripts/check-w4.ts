import 'dotenv/config'

// End-to-end check of the Week-4 work (TL and B2) against a RUNNING API and a real Supabase project.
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

function holds(name: string, ok: boolean, got: unknown): void {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `: got ${JSON.stringify(got)}`}`)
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

  const id = mine.body.id as string

  console.log('\n-- premium, price board, catalog (B1, B2)')
  expect('set the premium (50 EGP per gram)', await call(shop, 'PUT', '/shops/me/premium', { type: 'per_gram', value: 5000 }), 200)
  for (const old of (await call(shop, 'GET', '/shops/me/offers')).body) await call(shop, 'DELETE', `/shops/me/offers/${old.id}`)
  const board = await call(shop, 'GET', '/shops/me/price-board')
  expect('price board (404 means no gold price: run npm run fetch-prices)', board, 200)
  const product = await call(shop, 'POST', '/shops/me/products', { name: 'TEST coin', piece_type: 'coin', karat: 21, weight_g: 8 })
  expect('add a product', product, 201)
  holds('the product has a live price', product.body?.price_piasters > 0, product.body)
  expect('edit the product', await call(shop, 'PATCH', `/shops/me/products/${product.body?.id}`, { name: 'TEST coin 2' }), 200)
  expect('a customer cannot add a product', await call(customer, 'POST', '/shops/me/products', {}), 403)

  console.log('\n-- offers (T9)')
  const offer = { title: 'Test offer', premium_value: 2500, ends_at: new Date(Date.now() + 3_600_000).toISOString() }
  expect('not lower than the premium: refused', await call(shop, 'POST', '/shops/me/offers', { ...offer, premium_value: 5000 }), 400)
  const created = await call(shop, 'POST', '/shops/me/offers', offer)
  expect('start an offer', created, 201)
  expect('a second running offer is refused', await call(shop, 'POST', '/shops/me/offers', offer), 409)
  expect('a customer cannot see the offers', await call(customer, 'GET', '/shops/me/offers'), 403)

  console.log('\n-- marketplace (M-B1, B7)')
  const sorts = ['nearest', 'lowest_premium&premium_type=per_gram', 'price_for_weight&karat=21&weight_g=8', 'deals', 'rating', 'popular']
  for (const sort of sorts) {
    expect(`sort=${sort.split('&')[0]}`, await call(customer, 'GET', `/marketplace/shops?sort=${sort}&lat=30.04&lng=31.23`), 200)
  }
  const listed = (await call(customer, 'GET', '/marketplace/shops')).body.find((s: any) => s.id === id)
  holds('the test shop is listed with the offer premium', listed?.premium?.value === 2500, listed)
  holds(
    'no private fields',
    listed !== undefined && ['license_path', 'owner_id', 'rejection_reason'].every((key) => !(key in listed)),
    listed,
  )
  expect('deals', await call(customer, 'GET', '/marketplace/deals'), 200)
  expect('shop page', await call(customer, 'GET', `/marketplace/shops/${id}`), 200)
  expect('shop products', await call(customer, 'GET', `/marketplace/shops/${id}/products`), 200)
  expect('one product', await call(customer, 'GET', `/marketplace/products/${product.body?.id}`), 200)

  console.log('\n-- reviews (R2)')
  const review = { rating: 4, comment: 'Test review' }
  const path = `/marketplace/shops/${id}/reviews`
  const saved = await call(customer, 'PUT', `${path}/me`, review)
  expect('a customer who scanned can review', saved, 200)
  expect('the shop cannot review itself', await call(shop, 'PUT', `${path}/me`, review), 403)
  expect('the shop replies', await call(shop, 'PUT', `/shops/me/reviews/${saved.body?.id}/reply`, { reply: 'Thanks' }), 200)
  const all = await call(customer, 'GET', path)
  expect('the reviews are public', all, 200)
  holds('the rating is calculated, without user ids', all.body?.rating > 0 && !JSON.stringify(all.body).includes('user_id'), all.body)
  expect('a bad shop id', await call(customer, 'GET', '/marketplace/shops/abc/reviews'), 404)

  console.log('\n-- clean up')
  expect('end the offer', await call(shop, 'DELETE', `/shops/me/offers/${created.body?.id}`), 204)
  expect('delete the product', await call(shop, 'DELETE', `/shops/me/products/${product.body?.id}`), 204)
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
