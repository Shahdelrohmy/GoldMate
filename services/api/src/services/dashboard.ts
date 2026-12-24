import type { DashboardRepo } from '../db/dashboard.js'
import type { OfferRow, OffersRepo } from '../db/offers.js'
import type { ProductsRepo } from '../db/products.js'
import type { ReviewsRepo } from '../db/reviews.js'
import type { ShopsRepo } from '../db/shops.js'
import { salesDashboard } from '../domain/dashboard.js'
import { bestRunningOffer } from '../domain/offers.js'
import { bayesianRating } from '../domain/rating.js'
import { requireApprovedShop } from './approvedShop.js'
import { basePremium } from './premium.js'
import { readRatingSettings } from './reviews.js'

// Shop dashboard (B8). Rules: GET /shops/me/dashboard in contracts/openapi.yaml.

const publicOffer = ({ image_path: _path, ...offer }: OfferRow) => ({ ...offer, active: true })

export type DashboardDeps = {
  shops: ShopsRepo
  dashboard: DashboardRepo
  products: ProductsRepo
  offers: OffersRepo
  reviews: ReviewsRepo
}

export async function getDashboard(deps: DashboardDeps, userId: string, now: Date = new Date()) {
  const shop = await requireApprovedShop(deps.shops, userId)

  const [invoices, products, offers, reviews, ratingSettings] = await Promise.all([
    deps.dashboard.invoices(shop.id),
    deps.products.list(shop.id),
    deps.offers.list(shop.id),
    deps.reviews.list(shop.id),
    readRatingSettings(deps.reviews),
  ])

  const base = basePremium(shop)
  const activeOffer = bestRunningOffer(offers, base, now)

  const sales = salesDashboard(invoices, new Map(products.map((p) => [p.id, p.name])), now)

  return {
    ...sales,
    rating: bayesianRating(reviews.map((r) => r.rating), ratingSettings),
    reviews_count: reviews.length,
    active_offer: activeOffer ? publicOffer(activeOffer) : null,
  }
}
