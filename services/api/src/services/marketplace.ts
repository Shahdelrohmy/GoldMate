import { z } from 'zod'
import type { MarketplaceRepo, PublicShopRow } from '../db/marketplace.js'
import type { ProductRow, ProductsRepo } from '../db/products.js'
import { comparePremium, distanceKm, sortShops, type Location } from '../domain/marketplace.js'
import { isOfferRunning, type Premium } from '../domain/offers.js'
import { bayesianRating } from '../domain/rating.js'
import { effectivePremium, productPricePiasters, shopGramPrices } from '../domain/premium.js'
import { AppError } from '../middleware/error.js'
import type { LocationQuery, ShopsQuery } from './marketplaceInput.js'
import type { PriceReader } from './premium.js'
import { readRatingSettings } from './reviews.js'

// Marketplace (F-24). Rules: /marketplace in contracts/openapi.yaml and docs/marketplace.md.

export type MarketplaceDeps = { market: MarketplaceRepo; products: ProductsRepo; readPrice: PriceReader }

/** A missing or broken setting is a 500, never guessed. */
async function percentSetting(market: MarketplaceRepo, key: string): Promise<number> {
  const value = await market.readSetting(key)
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 100) {
    console.error(`app_settings.${key} must be a number from 0 to 100`)
    throw new AppError(500, 'internal_error', 'Something went wrong')
  }
  return value
}

/** null when there is no gold price yet. */
async function priceOrNull(readPrice: PriceReader) {
  return readPrice().catch((err: unknown) => {
    if (err instanceof AppError && err.code === 'price_unavailable') return null
    throw err
  })
}

const basePremium = (shop: PublicShopRow): Premium | null =>
  shop.premium_type === null || shop.premium_value === null
    ? null
    : { type: shop.premium_type, value: shop.premium_value }

type Wanted = { from: Location | null; piece?: { karat: 24 | 21 | 18; weightG: number } | undefined }

/**
 * Every approved shop as the MarketplaceShop schema. All of them are built together because the comparison
 * needs the premiums of the others.
 */
async function loadShops(deps: MarketplaceDeps, wanted: Wanted, now: Date) {
  const rows = await deps.market.approvedShops()
  const offers = await deps.market.offers(rows.map((r) => r.id))
  const tolerancePct = await percentSetting(deps.market, 'label_tolerance_pct')
  const dealPct = await percentSetting(deps.market, 'deal_threshold_pct')
  const price = await priceOrNull(deps.readPrice)
  const ratings = await deps.market.ratings(rows.map((r) => r.id))
  const ratingSettings = await readRatingSettings(deps.market)

  const withPremium = rows.map((row) => {
    const base = basePremium(row)
    const offer = offers.get(row.id) ?? null
    const running = offer !== null && isOfferRunning(offer, base, now)
    return { row, premium: effectivePremium(base, offer, now), activeOffer: running ? { ...offer, active: true } : null }
  })

  const shops = withPremium.map(({ row, premium, activeOffer }) => {
    const sameType = withPremium.flatMap((s) => (premium && s.premium?.type === premium.type ? [s.premium.value] : []))
    const comparison = premium
      ? comparePremium(premium.value, sameType, tolerancePct, dealPct)
      : { label: 'not_enough_data' as const, isStrongDeal: false }
    const { latitude, longitude } = row
    const stars = ratings.get(row.id) ?? []

    return {
      id: row.id,
      name: row.name,
      address: row.address,
      phone: row.phone,
      latitude,
      longitude,
      distance_km:
        wanted.from && latitude !== null && longitude !== null
          ? distanceKm(wanted.from, { latitude, longitude })
          : null,
      premium,
      comparison: { label: comparison.label, based_on_shops: sameType.length },
      is_strong_deal: comparison.isStrongDeal,
      active_offer: activeOffer,
      rating: bayesianRating(stars, ratingSettings),
      reviews_count: stars.length,
      price_for_weight_piasters:
        wanted.piece && premium && price
          ? productPricePiasters(wanted.piece.weightG, wanted.piece.karat, price.gram_price_piasters['24'], premium)
          : null,
    }
  })

  return { shops, price }
}

const from = (q: LocationQuery): Location | null =>
  q.lat === undefined || q.lng === undefined ? null : { latitude: q.lat, longitude: q.lng }

export async function listShops(deps: MarketplaceDeps, query: ShopsQuery, now: Date = new Date()) {
  const piece =
    query.karat !== undefined && query.weight_g !== undefined
      ? { karat: query.karat, weightG: query.weight_g }
      : undefined
  const { shops } = await loadShops(deps, { from: from(query), piece }, now)
  const listed = query.sort === 'lowest_premium' ? shops.filter((s) => s.premium?.type === query.premium_type) : shops
  return sortShops(listed, query.sort)
}

export async function listDeals(deps: MarketplaceDeps, query: LocationQuery, now: Date = new Date()) {
  const { shops } = await loadShops(deps, { from: from(query) }, now)
  return sortShops(shops.filter((s) => s.is_strong_deal || s.active_offer), 'deals')
}

/** 404 for an unknown id and for a shop that is not approved. */
async function findShop(deps: MarketplaceDeps, shopId: string, wanted: Wanted, now: Date) {
  const { shops, price } = await loadShops(deps, wanted, now)
  const shop = shops.find((s) => s.id === shopId.toLowerCase())
  if (!shop) throw new AppError(404, 'not_found', 'Shop not found')
  return { shop, price }
}

export async function getShop(deps: MarketplaceDeps, shopId: string, query: LocationQuery, now: Date = new Date()) {
  const { shop, price } = await findShop(deps, shopId, { from: from(query) }, now)
  const price_board =
    shop.premium && price
      ? {
          fetched_at: price.fetched_at,
          premium: shop.premium,
          gram_price_piasters: price.gram_price_piasters,
          shop_gram_price_piasters: shopGramPrices(price.gram_price_piasters, shop.premium),
          is_estimate: true,
        }
      : null
  return { ...shop, price_board }
}

function toProduct(
  { id, name, piece_type, karat, weight_g }: ProductRow,
  premium: Premium | null,
  price: Awaited<ReturnType<typeof priceOrNull>>,
) {
  return {
    id,
    name,
    piece_type,
    karat,
    weight_g,
    price_piasters:
      premium && price ? productPricePiasters(weight_g, karat, price.gram_price_piasters['24'], premium) : null,
    is_estimate: true,
  }
}

export async function listShopProducts(deps: MarketplaceDeps, shopId: string, now: Date = new Date()) {
  const { shop, price } = await findShop(deps, shopId, { from: null }, now)
  return (await deps.products.list(shop.id)).map((row) => toProduct(row, shop.premium, price))
}

export async function getProduct(deps: MarketplaceDeps, productId: string, now: Date = new Date()) {
  const notFound = new AppError(404, 'not_found', 'Product not found')
  if (!z.guid().safeParse(productId).success) throw notFound
  const row = await deps.market.findProduct(productId)
  if (!row) throw notFound

  const { shops, price } = await loadShops(deps, { from: null }, now)
  const shop = shops.find((s) => s.id === row.tenant_id)
  if (!shop) throw notFound // the shop is not approved
  return { ...toProduct(row, shop.premium, price), shop }
}
