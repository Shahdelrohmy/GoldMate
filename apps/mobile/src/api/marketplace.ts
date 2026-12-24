// M1 (W4): shop catalog (F-21), shop dashboard, Marketplace pages (F-24), reviews (F-23) and the customer QR scan (F-10).
// Shapes follow contracts/openapi.yaml 1.8.0. These calls always use the real API (set EXPO_PUBLIC_USE_MOCK=false to try them).
import type { Karat, PieceType } from '../types'
import { apiFetch, ApiError } from './client'
import type { GoldRecord } from './contract'

export type PremiumType = 'per_piece' | 'per_gram' | 'percent'
export type ShopPremium = { type: PremiumType; value: number }

export type ShopOffer = {
  id: string
  title: string
  premium_value: number
  ends_at: string
  premium_type: PremiumType
  starts_at: string
  active: boolean
  image_url?: string | null
}

export type PriceBoard = {
  fetched_at: string
  premium: ShopPremium
  gram_price_piasters: Record<string, number>
  shop_gram_price_piasters: Record<string, number>
  is_estimate: boolean
}

/** image_path: file in the public bucket shop-images (<my user id>/<file>); null removes the photo; undefined keeps it. */
export type ShopProductInput = { name: string; piece_type: PieceType; karat: Karat; weight_g: number; image_path?: string | null }
export type ShopProduct = Omit<ShopProductInput, 'image_path'> & { id: string; price_piasters: number | null; is_estimate: boolean; image_url?: string | null }

// MVP (contract 1.10.0): the Marketplace shows products and offers of all approved shops.
export type MarketplaceProductCard = {
  id: string
  name: string
  piece_type: PieceType
  karat: Karat
  weight_g: number
  image_url: string | null
  price_piasters: number | null
  is_estimate: boolean
  sales_count: number
  shop: { id: string; name: string; rating: number | null; reviews_count: number; has_offer: boolean; offer_title: string | null }
}
export type MarketplaceOffer = {
  id: string
  title: string
  image_url: string | null
  premium_type: PremiumType
  premium_value: number
  starts_at: string
  ends_at: string
  base_premium_value: number | null
  discount_value: number | null
  shop: { id: string; name: string; rating: number | null }
}

export type ComparisonLabel = 'below' | 'at' | 'above' | 'not_enough_data'

export type MarketplaceShop = {
  id: string
  name: string
  address: string
  phone: string
  latitude: number | null
  longitude: number | null
  distance_km: number | null
  premium: ShopPremium | null
  comparison: { label: ComparisonLabel; based_on_shops: number }
  is_strong_deal: boolean
  active_offer: ShopOffer | null
  rating: number | null
  reviews_count: number
  price_for_weight_piasters: number | null
}
export type MarketplaceShopDetail = MarketplaceShop & { price_board: PriceBoard | null }
export type MarketplaceProduct = ShopProduct & { shop: MarketplaceShop }

export type SalesTotals = { count: number; weight_g: number; amount_piasters: number }
export type ShopDashboard = {
  today: SalesTotals
  month: SalesTotals
  all_time: SalesTotals
  by_piece_type: Record<string, SalesTotals>
  by_karat: Record<string, SalesTotals>
  top_products: { product_id: string; name: string; count: number }[]
  recent_invoices: { id: string; piece_type: PieceType; karat: Karat; weight_g: number; price_piasters: number; status: 'redeemed' | 'pending' | 'expired'; created_at: string }[]
  unredeemed_count: number
  rating: number | null
  reviews_count: number
  active_offer: ShopOffer | null
}

export type Review = { id: string; rating: number; comment: string | null; reply: string | null; replied_at: string | null; created_at: string; mine: boolean }
export type ReviewList = { rating: number | null; reviews_count: number; reviews: Review[] }
export type ReviewInput = { rating: number; comment: string | null }

export type Coords = { lat: number; lng: number }
const withCoords = (path: string, at?: Coords) => (at ? `${path}?lat=${at.lat}&lng=${at.lng}` : path)
const id = (value: string) => encodeURIComponent(value)

// ---------- My catalog (F-21, approved shop) ----------
export const getMyProducts = () => apiFetch<ShopProduct[]>('/shops/me/products')
export const createMyProduct = (body: ShopProductInput) => apiFetch<ShopProduct>('/shops/me/products', { method: 'POST', body })
export const updateMyProduct = (productId: string, body: Partial<ShopProductInput>) =>
  apiFetch<ShopProduct>(`/shops/me/products/${id(productId)}`, { method: 'PATCH', body })
export const deleteMyProduct = (productId: string) => apiFetch<void>(`/shops/me/products/${id(productId)}`, { method: 'DELETE' })

// ---------- My dashboard ----------
export const getMyDashboard = () => apiFetch<ShopDashboard>('/shops/me/dashboard')

// ---------- Marketplace pages (customer) ----------
export const getMarketplaceShop = (shopId: string, at?: Coords) => apiFetch<MarketplaceShopDetail>(withCoords(`/marketplace/shops/${id(shopId)}`, at))
export const getMarketplaceShopProducts = (shopId: string) => apiFetch<ShopProduct[]>(`/marketplace/shops/${id(shopId)}/products`)
export const getMarketplaceProduct = (productId: string) => apiFetch<MarketplaceProduct>(`/marketplace/products/${id(productId)}`)

// ---------- Reviews (F-23) ----------
export const getShopReviews = (shopId: string) => apiFetch<ReviewList>(`/marketplace/shops/${id(shopId)}/reviews`)

/** My review of this shop, or null when I have none (the API answers 404). */
export async function getMyReview(shopId: string): Promise<Review | null> {
  try {
    return await apiFetch<Review>(`/marketplace/shops/${id(shopId)}/reviews/me`)
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null
    throw error
  }
}

/** Writes or edits my review. 403 = no redeemed QR invoice from this shop (or I own the shop). */
export const saveMyReview = (shopId: string, body: ReviewInput) =>
  apiFetch<Review>(`/marketplace/shops/${id(shopId)}/reviews/me`, { method: 'PUT', body })

// ---------- Scan a shop QR (F-10) ----------
/** Adds the invoice to my Vault once. ApiError: 404 not_found, 409 token_used, 410 token_expired. */
export const redeemShopQr = (token: string) => apiFetch<GoldRecord>('/vault/redeem-qr', { method: 'POST', body: { token } })
