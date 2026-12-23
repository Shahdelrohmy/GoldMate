import { z } from 'zod'
import type { ReviewRow, ReviewsRepo } from '../db/reviews.js'
import type { ShopsRepo } from '../db/shops.js'
import { bayesianRating, type RatingSettings } from '../domain/rating.js'
import { AppError } from '../middleware/error.js'
import { requireApprovedShop } from './approvedShop.js'
import { replySchema, reviewInputSchema } from './reviewsInput.js'

export type ReviewInput = z.infer<typeof reviewInputSchema>
export type ReviewReplyInput = z.infer<typeof replySchema>

const DEFAULT_RATING_SETTINGS: RatingSettings = {
  priorMean: 3.5,
  priorWeight: 5,
  lowStarWeight: 2,
}

function toReview(row: ReviewRow, userId: string) {
  // user_id is intentionally not exposed by the API contract.
  const { user_id, ...review } = row
  return { ...review, mine: user_id === userId }
}

function settingNumber(value: unknown, key: string, fallback: number): number {
  const parsed = value === null || value === undefined ? fallback : Number(value)

  if (!Number.isFinite(parsed)) {
    throw new Error(`Invalid app_settings value for ${key}`)
  }

  return parsed
}

export async function readRatingSettings(reviews: Pick<ReviewsRepo, 'readSetting'>): Promise<RatingSettings> {
  const [mean, weight, lowStarWeight] = await Promise.all([
    reviews.readSetting('rating_prior_mean'),
    reviews.readSetting('rating_prior_weight'),
    reviews.readSetting('low_star_weight'),
  ])

  const settings: RatingSettings = {
    priorMean: settingNumber(mean, 'rating_prior_mean', DEFAULT_RATING_SETTINGS.priorMean),
    priorWeight: settingNumber(weight, 'rating_prior_weight', DEFAULT_RATING_SETTINGS.priorWeight),
    lowStarWeight: settingNumber(lowStarWeight, 'low_star_weight', DEFAULT_RATING_SETTINGS.lowStarWeight),
  }

  if (
    settings.priorMean < 1 ||
    settings.priorMean > 5 ||
    settings.priorWeight <= 0 ||
    settings.lowStarWeight <= 0
  ) {
    throw new Error('Invalid shop rating settings')
  }

  return settings
}

/** Reviews received by the authenticated, approved shop owner. */
export async function listShopReviews(
  shops: ShopsRepo,
  reviews: ReviewsRepo,
  userId: string,
) {
  const shop = await requireApprovedShop(shops, userId)
  const [rows, settings] = await Promise.all([
    reviews.list(shop.id),
    readRatingSettings(reviews),
  ])

  return {
    rating: bayesianRating(rows.map((row) => row.rating), settings),
    reviews_count: rows.length,
    reviews: rows.map((row) => toReview(row, userId)),
  }
}

/** Reply to a review belonging to the authenticated shop. */
export async function replyToReview(
  shops: ShopsRepo,
  reviews: ReviewsRepo,
  userId: string,
  reviewId: string,
  input: ReviewReplyInput,
) {
  const shop = await requireApprovedShop(shops, userId)

  if (!z.guid().safeParse(reviewId).success) {
    throw new AppError(404, 'not_found', 'Review not found')
  }

  const updated = await reviews.setReply(shop.id, reviewId, input.reply)

  if (!updated) throw new AppError(404, 'not_found', 'Review not found')

  return toReview(updated, userId)
}

/** 404 for a malformed id too: the database would answer it with an error (500). */
async function approvedShopOr404(reviews: ReviewsRepo, shopId: string) {
  const shop = z.guid().safeParse(shopId).success ? await reviews.findApprovedShop(shopId) : null
  if (!shop) throw new AppError(404, 'not_found', 'Shop not found')
  return shop
}

/** Public reviews and calculated rating for an approved marketplace shop. */
export async function listMarketplaceReviews(
  reviews: ReviewsRepo,
  shopId: string,
  userId: string,
) {
  const shop = await approvedShopOr404(reviews, shopId)

  const [rows, settings] = await Promise.all([
    reviews.list(shop.id),
    readRatingSettings(reviews),
  ])

  return {
    rating: bayesianRating(rows.map((row) => row.rating), settings),
    reviews_count: rows.length,
    reviews: rows.map((row) => toReview(row, userId)),
  }
}

/** Read the authenticated user's review for one approved shop. */
export async function getMyReview(
  reviews: ReviewsRepo,
  shopId: string,
  userId: string,
) {
  const shop = await approvedShopOr404(reviews, shopId)

  const review = await reviews.findByUser(shop.id, userId)

  if (!review) throw new AppError(404, 'not_found', 'Review not found')

  return toReview(review, userId)
}

/** Create or update a review after verifying the user's purchase. */
export async function saveMyReview(
  reviews: ReviewsRepo,
  shopId: string,
  userId: string,
  input: ReviewInput,
) {
  const shop = await approvedShopOr404(reviews, shopId)

  if (shop.owner_id === userId) {
    throw new AppError(403, 'forbidden', 'A shop owner cannot review their own shop')
  }

  const verifiedPurchase = await reviews.hasRedeemedInvoice(shop.id, userId)

  if (!verifiedPurchase) {
    throw new AppError(403, 'forbidden', 'A verified purchase is required to review this shop')
  }

  const saved = await reviews.upsert(shop.id, userId, input)

  return toReview(saved, userId)
}