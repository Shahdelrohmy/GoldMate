// Shop rating (F-23): weighted average with Bayesian correction. A fixed formula, not AI.
// Pure function: the numbers come from app_settings (rating_prior_mean, rating_prior_weight, low_star_weight).

export type RatingSettings = {
  /** Starting average of the formula (1 to 5). */
  priorMean: number
  /** How many reviews the starting average counts for. */
  priorWeight: number
  /** Weight of a 1 or 2 star review. Other reviews weigh 1. */
  lowStarWeight: number
}

function assertStars(stars: number): void {
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) {
    throw new RangeError(`stars must be a whole number from 1 to 5, got ${stars}`)
  }
}

/** 1 or 2 stars weigh `lowStarWeight`, everything else weighs 1. */
export function reviewWeight(stars: number, lowStarWeight: number): number {
  assertStars(stars)
  return stars <= 2 ? lowStarWeight : 1
}

/**
 * (priorWeight * priorMean + sum(weight * stars)) / (priorWeight + sum(weight)), rounded to 2 decimals.
 * Returns null when there are no reviews.
 */
export function bayesianRating(stars: number[], settings: RatingSettings): number | null {
  if (stars.length === 0) return null

  let weightSum = 0
  let weightedStars = 0
  for (const s of stars) {
    const w = reviewWeight(s, settings.lowStarWeight)
    weightSum += w
    weightedStars += w * s
  }

  const result =
    (settings.priorWeight * settings.priorMean + weightedStars) / (settings.priorWeight + weightSum)
  return Math.round((result + Number.EPSILON) * 100) / 100
}