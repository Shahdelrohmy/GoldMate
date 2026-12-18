import type { DashboardRepo } from '../db/dashboard.js'
import type { OffersRepo } from '../db/offers.js'
import type { ProductsRepo } from '../db/products.js'
import type { ReviewsRepo } from '../db/reviews.js'
import type { ShopsRepo } from '../db/shops.js'
import { salesDashboard } from '../domain/dashboard.js'
import { isOfferRunning } from '../domain/offers.js'
import { bayesianRating } from '../domain/rating.js'
import { requireApprovedShop } from './approvedShop.js'
import { basePremium } from './premium.js'
import { readRatingSettings } from './reviews.js'

// Shop dashboard (B8). Rules: GET /shops/me/dashboard in contracts/openapi.yaml.

export type DashboardDeps = {
  shops: ShopsRepo
  dashboard: DashboardRepo
  products: ProductsRepo
  offers: OffersRepo
  reviews: ReviewsRepo
}

export async function getDashboard(deps: DashboardDeps, userId: string, now: Date = new Date()) {
  const shop = await requireApprovedShop(deps.shops, userId)

  const [invoices, products, offer, reviews, ratingSettings] = await Promise.all([
    deps.dashboard.invoices(shop.id),
    deps.products.list(shop.id),
    deps.offers.find(shop.id),
    deps.reviews.list(shop.id),
    readRatingSettings(deps.reviews),
  ])

  const sales = salesDashboard(invoices, new Map(products.map((p) => [p.id, p.name])), now)

  return {
    ...sales,
    rating: bayesianRating(reviews.map((r) => r.rating), ratingSettings),
    reviews_count: reviews.length,
    active_offer: offer && isOfferRunning(offer, basePremium(shop), now) ? { ...offer, active: true } : null,
  }
}
