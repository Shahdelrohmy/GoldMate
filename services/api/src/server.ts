import 'dotenv/config'
import { createApp } from './app.js'
import { loadEnv } from './config/env.js'
import { saveGoldPrice } from './db/goldPrices.js'
import { createAdminRepo } from './db/admin.js'
import { createNotificationsRepo } from './db/notifications.js'
import { createOrdersRepo } from './db/orders.js'
import { createAdminModerationRepo } from './db/adminModeration.js'
import { createAdminStatsRepo } from './db/adminStats.js'
import { createAccountRepo } from './db/account.js'
import { createConsentsRepo } from './db/consents.js'
import { createDashboardRepo } from './db/dashboard.js'
import { createInvoicesRepo } from './db/invoices.js'
import { createMarketplaceRepo } from './db/marketplace.js'
import { createAdminClient } from './db/supabase.js'
import { createOffersRepo } from './db/offers.js'
import { createPriceRangesRepo } from './db/priceRanges.js'
import { createProductsRepo } from './db/products.js'
import { createReviewsRepo } from './db/reviews.js'
import { createShopsRepo } from './db/shops.js'
import { createVaultRepo } from './db/vault.js'
import { createZakatRepo } from './db/zakat.js'
import { createSupabaseVerifier } from './services/auth.js'
import { fetchPrices } from './services/priceFetcher.js'
import { startPriceJob } from './services/priceJob.js'
import { startZakatReminderJob } from './services/zakatReminderJob.js'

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
  adminStatsRepo: createAdminStatsRepo(supabase),
  adminModerationRepo: createAdminModerationRepo(supabase),
  ordersRepo: createOrdersRepo(supabase),
  notificationsRepo: createNotificationsRepo(supabase),
  shopsRepo: createShopsRepo(supabase),
  invoicesRepo: createInvoicesRepo(supabase),
  offersRepo: createOffersRepo(supabase),
  productsRepo: createProductsRepo(supabase),
  marketplaceRepo: createMarketplaceRepo(supabase),
  reviewsRepo: createReviewsRepo(supabase),
  dashboardRepo: createDashboardRepo(supabase),
  adminWebOrigins: env.adminWebOrigins,
})

if (env.priceJobEnabled) {
  const sources = { goldUrl: env.goldPriceApiUrl, fxUrl: env.fxApiUrl }
  startPriceJob({ fetchPrices: () => fetchPrices(sources), save: (prices) => saveGoldPrice(supabase, prices) })
  console.log('Hourly price job is ON')
}

if (env.zakatReminderJobEnabled) {
  const zakatRepo = createZakatRepo(supabase)
  startZakatReminderJob({ listActiveHawls: () => zakatRepo.listActiveHawls() })
  console.log('Daily zakat reminder job is ON')
}

app.listen(env.port, () => {
  console.log(`GoldMate API listening on http://localhost:${env.port}`)
})