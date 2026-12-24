// M2 (W4): my offers (M5) and the reviews of my shop with replies (R4, F-23). Approved shop only.
// Shapes follow contracts/openapi.yaml 1.8.0. These calls always use the real API.
import { apiFetch } from './client'
import type { ReviewList, ShopOffer } from './marketplace'

const id = (value: string) => encodeURIComponent(value)

export type ShopOfferInput = { title: string; premium_value: number; ends_at: string; image_path?: string | null }

/** My offers (several can run at once). An empty list means there is no offer. */
export const getMyOffers = () => apiFetch<ShopOffer[]>('/shops/me/offers')
/** premium_value uses the shop premium type and must be LOWER than the base premium (money in whole piasters). 409 = no premium set, or 20 offers already. */
export const createMyOffer = (body: ShopOfferInput) => apiFetch<ShopOffer>('/shops/me/offers', { method: 'POST', body })
export const endMyOffer = (offerId: string) => apiFetch<void>(`/shops/me/offers/${id(offerId)}`, { method: 'DELETE' })

export const getMyShopReviews = () => apiFetch<ReviewList>('/shops/me/reviews')
export const replyToReview = (reviewId: string, reply: string) =>
  apiFetch<ReviewList['reviews'][number]>(`/shops/me/reviews/${id(reviewId)}/reply`, { method: 'PUT', body: { reply } })
