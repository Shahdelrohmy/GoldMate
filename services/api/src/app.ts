import express, { type Express } from 'express'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { AdminRepo } from './db/admin.js'
import type { AdminModerationRepo } from './db/adminModeration.js'
import type { AdminStatsRepo } from './db/adminStats.js'
import type { AccountRepo } from './db/account.js'
import type { ConsentsRepo } from './db/consents.js'
import type { DashboardRepo } from './db/dashboard.js'
import type { InvoicesRepo } from './db/invoices.js'
import type { MarketplaceRepo } from './db/marketplace.js'
import type { NotificationsRepo } from './db/notifications.js'
import type { OrderRow, OrdersRepo } from './db/orders.js'
import type { OffersRepo } from './db/offers.js'
import type { PriceRangesRepo } from './db/priceRanges.js'
import type { ReviewsRepo } from './db/reviews.js'
import type { ProductsRepo } from './db/products.js'
import type { ShopsRepo } from './db/shops.js'
import type { VaultRepo } from './db/vault.js'
import type { ZakatRepo } from './db/zakat.js'
import { cors } from './middleware/cors.js'
import { errorHandler, notFound } from './middleware/error.js'
import { adminRouter } from './routes/admin.js'
import { adminModerationRouter } from './routes/adminModeration.js'
import { adminPricesRouter } from './routes/adminPrices.js'
import { adminStatsRouter } from './routes/adminStats.js'
import { calculatorsRouter } from './routes/calculators.js'
import { consentsRouter } from './routes/consents.js'
import { dashboardRouter } from './routes/dashboard.js'
import { healthRouter } from './routes/health.js'
import { invoicesRouter } from './routes/invoices.js'
import { marketplaceRouter } from './routes/marketplace.js'
import { notificationsRouter } from './routes/notifications.js'
import { ordersRouter } from './routes/orders.js'
import { notify } from './services/notifications.js'
import { publicRouter } from './routes/public.js'
import { meRouter } from './routes/me.js'
import { offersRouter } from './routes/offers.js'
import { premiumRouter } from './routes/premium.js'
import { priceCheckRouter } from './routes/priceCheck.js'
import { pricesRouter } from './routes/prices.js'
import { productsRouter } from './routes/products.js'
import { reviewsRouter } from './routes/reviews.js'
import { shopsRouter } from './routes/shops.js'
import { vaultRouter } from './routes/vault.js'
import { zakatRouter } from './routes/zakat.js'
import type { TokenVerifier } from './services/auth.js'
import type { PriceReader } from './services/premium.js'
import { getLatestPriceSnapshot } from './services/prices.js'

// Builds the Express app. No listening and no env reads here, so tests can create it freely.
export function createApp(deps: {
  verifyToken: TokenVerifier
  supabase?: SupabaseClient
  vaultRepo?: VaultRepo
  zakatRepo?: ZakatRepo
  consentsRepo?: ConsentsRepo
  accountRepo?: AccountRepo
  priceRangesRepo?: PriceRangesRepo
  adminRepo?: AdminRepo
  adminStatsRepo?: AdminStatsRepo
  adminModerationRepo?: AdminModerationRepo
  shopsRepo?: ShopsRepo
  invoicesRepo?: InvoicesRepo
  offersRepo?: OffersRepo
  productsRepo?: ProductsRepo
  marketplaceRepo?: MarketplaceRepo
  ordersRepo?: OrdersRepo
  notificationsRepo?: NotificationsRepo
  reviewsRepo?: ReviewsRepo
  dashboardRepo?: DashboardRepo
  /** Latest market price. Default: read with `supabase`. Tests pass their own. */
  readPrice?: PriceReader
  /** Browser origins that may call the API (the Admin web). */
  adminWebOrigins?: string[]
}): Express {
  const app = express()
  app.disable('x-powered-by')
  app.use(cors(deps.adminWebOrigins ?? []))
  app.use(express.json({ limit: '1mb' }))

  app.use(healthRouter())
  app.use(meRouter(deps.verifyToken, deps.accountRepo, deps.consentsRepo))
  if (deps.supabase) app.use(pricesRouter(deps.verifyToken, deps.supabase))
  if (deps.supabase) app.use(adminPricesRouter(deps.verifyToken, deps.supabase))
  if (deps.vaultRepo) app.use(vaultRouter(deps.verifyToken, deps.vaultRepo, deps.zakatRepo))
  if (deps.vaultRepo) app.use(calculatorsRouter(deps.verifyToken, deps.vaultRepo))
  if (deps.vaultRepo && deps.zakatRepo) app.use(zakatRouter(deps.verifyToken, deps.vaultRepo, deps.zakatRepo))
  if (deps.vaultRepo && deps.priceRangesRepo) app.use(priceCheckRouter(deps.verifyToken, deps.vaultRepo, deps.priceRangesRepo))
  if (deps.consentsRepo) app.use(consentsRouter(deps.verifyToken, deps.consentsRepo))

  if (deps.shopsRepo) app.use(shopsRouter(deps.verifyToken, deps.shopsRepo))

  if (deps.shopsRepo && deps.invoicesRepo) app.use(invoicesRouter(deps.verifyToken, deps.shopsRepo, deps.invoicesRepo, deps.vaultRepo, deps.zakatRepo))

  if (deps.shopsRepo && deps.offersRepo) app.use(offersRouter(deps.verifyToken, deps.shopsRepo, deps.offersRepo))

  const { supabase } = deps
  const readPrice = deps.readPrice ?? (supabase && (() => getLatestPriceSnapshot(supabase)))
  if (deps.shopsRepo && deps.offersRepo && readPrice) {
    app.use(premiumRouter(deps.verifyToken, deps.shopsRepo, deps.offersRepo, readPrice))
  }

  if (deps.shopsRepo && deps.offersRepo && deps.productsRepo && readPrice) {
    app.use(productsRouter(deps.verifyToken, deps.shopsRepo, deps.offersRepo, deps.productsRepo, readPrice))
  }

  if (deps.marketplaceRepo && deps.productsRepo && readPrice) {
    const market = { market: deps.marketplaceRepo, products: deps.productsRepo, readPrice }
    app.use(marketplaceRouter(deps.verifyToken, market))
    const inbox = deps.notificationsRepo
    // An app customer gets a notification when the order is paid, ready or completed (guests have no account).
    const onChange = inbox
      ? async (o: OrderRow) => {
          if (o.user_id && o.status !== 'awaiting_payment' && o.status !== 'cancelled') {
            await notify(inbox, o.user_id, 'order_update', { order_id: o.id, status: o.status, shop_name: o.shop_name, product_name: o.product_name }, `order:${o.id}:${o.status}`)
          }
        }
      : undefined
    const orders = deps.ordersRepo ? { orders: deps.ordersRepo, market, ...(onChange ? { onChange } : {}) } : undefined
    if (orders && deps.shopsRepo) app.use(ordersRouter(deps.verifyToken, deps.shopsRepo, orders))
    app.use(publicRouter(market, orders))
  }

  if (deps.notificationsRepo) app.use(notificationsRouter(deps.verifyToken, deps.notificationsRepo))

  if (deps.shopsRepo && deps.reviewsRepo) app.use(reviewsRouter(deps.verifyToken, deps.shopsRepo, deps.reviewsRepo))

  if (deps.shopsRepo && deps.dashboardRepo && deps.productsRepo && deps.offersRepo && deps.reviewsRepo) {
    app.use(
      dashboardRouter(deps.verifyToken, {
        shops: deps.shopsRepo,
        dashboard: deps.dashboardRepo,
        products: deps.productsRepo,
        offers: deps.offersRepo,
        reviews: deps.reviewsRepo,
      }),
    )
  }

  if (deps.adminRepo) app.use(adminRouter(deps.verifyToken, deps.adminRepo))
  if (deps.adminRepo && deps.adminModerationRepo) app.use(adminModerationRouter(deps.verifyToken, deps.adminRepo, deps.adminModerationRepo))
  if (deps.adminStatsRepo) app.use(adminStatsRouter(deps.verifyToken, deps.adminStatsRepo))

  app.use(notFound)
  app.use(errorHandler)
  return app
}