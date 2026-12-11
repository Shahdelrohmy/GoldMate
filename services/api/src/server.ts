import 'dotenv/config'
import { createApp } from './app.js'
import { loadEnv } from './config/env.js'
import { saveGoldPrice } from './db/goldPrices.js'
import { createAdminRepo } from './db/admin.js'
import { createAccountRepo } from './db/account.js'
import { createConsentsRepo } from './db/consents.js'
import { createAdminClient } from './db/supabase.js'
import { createPriceRangesRepo } from './db/priceRanges.js'
import { createVaultRepo } from './db/vault.js'
import { createZakatRepo } from './db/zakat.js'
import { createSupabaseVerifier } from './services/auth.js'
import { fetchPrices } from './services/priceFetcher.js'
import { startPriceJob } from './services/priceJob.js'

const env = loadEnv()
const supabase = createAdminClient(env.supabaseUrl, env.supabaseSecretKey)

const app = createApp({
  verifyToken: createSupabaseVerifier(supabase),
  supabase,
  vaultRepo: createVaultRepo(supabase),
  zakatRepo: createZakatRepo(supabase),
  consentsRepo: createConsentsRepo(supabase),
  accountRepo: createAccountRepo(supabase),
  priceRangesRepo: createPriceRangesRepo(supabase),
  adminRepo: createAdminRepo(supabase),
  adminWebOrigins: env.adminWebOrigins,
})

if (env.priceJobEnabled) {
  const sources = { goldUrl: env.goldPriceApiUrl, fxUrl: env.fxApiUrl }
  startPriceJob({ fetchPrices: () => fetchPrices(sources), save: (prices) => saveGoldPrice(supabase, prices) })
  console.log('Hourly price job is ON')
}

app.listen(env.port, () => {
  console.log(`GoldMate API listening on http://localhost:${env.port}`)
})