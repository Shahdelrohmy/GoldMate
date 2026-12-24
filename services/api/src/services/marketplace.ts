import { z } from 'zod'
import type { MarketplaceRepo, PublicShopRow } from '../db/marketplace.js'
import type { OfferRow } from '../db/offers.js'
import type { ProductRow, ProductsRepo } from '../db/products.js'
import { comparePremium, distanceKm, sortShops, type Location } from '../domain/marketplace.js'
import { bestRunningOffer, isOfferRunning, type Premium } from '../domain/offers.js'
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

const publicOffer = ({ image_path: _path, ...offer }: OfferRow) => ({ ...offer, active: true })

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
    const shopOffers = offers.get(row.id) ?? []
    const offer = bestRunningOffer(shopOffers, base, now)
    return {
      row,
      premium: effectivePremium(base, offer, now),
      base,
      activeOffer: offer ? publicOffer(offer) : null,
      runningOffers: shopOffers.filter((o) => isOfferRunning(o, base, now)),
    }
  })

  const shops = withPremium.map(({ row, premium, activeOffer, base: _base }) => {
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

  return { shops, price, withPremium }
}

const from = (q: LocationQuery): Location | null =>
  q.lat === undefined || q.lng === undefined ? null : { latitude: q.lat, longitude: q.lng }

export async function listShops(deps: MarketplaceDeps, query: ShopsQuery, now: Date = new Date()) {
  const piece =
    query.karat !== undefined && query.weight_g !== undefined
      ? { karat: query.karat, weightG: query.weight_g }
      : undefined
  const { shops: all } = await loadShops(deps, { from: from(query), piece }, now)
  const needle = query.q?.toLocaleLowerCase()
  const shops = needle
    ? all.filter((s) => `${s.name} ${s.address}`.toLocaleLowerCase().includes(needle))
    : all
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
  { id, name, piece_type, karat, weight_g, image_url }: ProductRow,
  premium: Premium | null,
  price: Awaited<ReturnType<typeof priceOrNull>>,
) {
  return {
    id,
    name,
    piece_type,
    karat,
    weight_g,
    image_url,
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

// ---- Marketplace: products of all approved shops, best sellers and offers ----

export type ProductsQuery = {
  q?: string | undefined
  sort: 'best_selling' | 'newest' | 'price_asc' | 'price_desc' | 'offers'
  piece_type?: ProductRow['piece_type'] | undefined
  karat?: 24 | 21 | 18 | undefined
  limit: number
}

export async function listMarketplaceProducts(deps: MarketplaceDeps, query: ProductsQuery, now: Date = new Date()) {
  const { shops, price, withPremium } = await loadShops(deps, { from: null }, now)
  const shopIds = shops.map((s) => s.id)
  const [rows, sales] = await Promise.all([deps.products.listMany(shopIds), deps.market.salesCounts(shopIds)])
  const shopById = new Map(shops.map((s) => [s.id, s]))
  const baseById = new Map(withPremium.map((w) => [w.row.id, w.base]))
  const needle = query.q?.toLocaleLowerCase()

  const cards = rows.flatMap((row) => {
    const shop = shopById.get(row.tenant_id)
    if (!shop) return []
    if (query.piece_type && row.piece_type !== query.piece_type) return []
    if (query.karat && row.karat !== query.karat) return []
    if (needle && !`${row.name} ${shop.name}`.toLocaleLowerCase().includes(needle)) return []
    const base = baseById.get(row.tenant_id) ?? null
    const hasOffer = shop.active_offer !== null && base !== null
    return [
      {
        ...toProduct(row, shop.premium, price),
        created_at: row.created_at,
        sales_count: sales.get(row.id) ?? 0,
        shop: {
          id: shop.id,
          name: shop.name,
          rating: shop.rating,
          reviews_count: shop.reviews_count,
          has_offer: hasOffer,
          offer_title: shop.active_offer?.title ?? null,
        },
      },
    ]
  })

  const priceOf = (c: { price_piasters: number | null }) => c.price_piasters
  const byPrice = (dir: 1 | -1) => (a: (typeof cards)[number], b: (typeof cards)[number]) => {
    const pa = priceOf(a)
    const pb = priceOf(b)
    if (pa === null && pb === null) return 0
    if (pa === null) return 1
    if (pb === null) return -1
    return (pa - pb) * dir
  }
  const sorted = [...cards]
  if (query.sort === 'best_selling') sorted.sort((a, b) => b.sales_count - a.sales_count || b.created_at.localeCompare(a.created_at))
  else if (query.sort === 'newest') sorted.sort((a, b) => b.created_at.localeCompare(a.created_at))
  else if (query.sort === 'price_asc') sorted.sort(byPrice(1))
  else if (query.sort === 'price_desc') sorted.sort(byPrice(-1))
  else sorted.sort((a, b) => Number(b.shop.has_offer) - Number(a.shop.has_offer) || b.sales_count - a.sales_count)

  return sorted.slice(0, query.limit).map(({ created_at: _createdAt, ...card }) => card)
}

/** Running offers of every approved shop, the biggest saving first. */
export async function listMarketplaceOffers(deps: MarketplaceDeps, now: Date = new Date()) {
  const { shops, withPremium } = await loadShops(deps, { from: null }, now)
  const shopById = new Map(shops.map((s) => [s.id, s]))
  return withPremium
    .flatMap(({ row, base, runningOffers }) =>
      runningOffers.map((offer) => ({
        id: offer.id,
        title: offer.title,
        image_url: offer.image_url,
        premium_type: offer.premium_type,
        premium_value: offer.premium_value,
        starts_at: offer.starts_at,
        ends_at: offer.ends_at,
        base_premium_value: base ? base.value : null,
        discount_value: base ? Math.round((base.value - offer.premium_value) * 100) / 100 : null,
        shop: { id: row.id, name: row.name, rating: shopById.get(row.id)?.rating ?? null },
      })),
    )
    .sort((a, b) => (b.discount_value ?? 0) - (a.discount_value ?? 0) || a.ends_at.localeCompare(b.ends_at))
}
