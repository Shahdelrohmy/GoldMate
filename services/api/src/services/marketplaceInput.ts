import { z } from 'zod'

// Query strings of /marketplace. Every value arrives as text.
const num = (name: string, min: number, max: number) =>
  z
    .string(`${name} must be a number`)
    .trim()
    .min(1, `${name} must be a number`)
    .transform(Number)
    .pipe(z.number(`${name} must be a number`).min(min, `${name} is too small`).max(max, `${name} is too large`))

const location = {
  lat: num('lat', -90, 90).optional(),
  lng: num('lng', -180, 180).optional(),
}
const bothOrNone = (q: { lat?: number | undefined; lng?: number | undefined }) =>
  (q.lat === undefined) === (q.lng === undefined)

export const locationQuery = z.object(location).refine(bothOrNone, 'Send lat and lng together')

export const shopsQuery = z
  .object({
    ...location,
    sort: z
      .enum(['nearest', 'lowest_premium', 'price_for_weight', 'deals', 'rating', 'popular'], 'Unknown sort')
      .default('nearest'),
    premium_type: z.enum(['per_piece', 'per_gram', 'percent'], 'Unknown premium_type').optional(),
    karat: z.enum(['24', '21', '18'], 'karat must be 24, 21 or 18').transform((k) => Number(k) as 24 | 21 | 18).optional(),
    weight_g: num('weight_g', 0.001, 9_999_999).optional(),
    q: z.string().trim().min(1).max(60, 'q is too long').optional(),
  })
  .refine(bothOrNone, 'Send lat and lng together')
  .refine((q) => q.sort !== 'lowest_premium' || q.premium_type !== undefined, 'premium_type is required for this sort')
  .refine(
    (q) => q.sort !== 'price_for_weight' || (q.karat !== undefined && q.weight_g !== undefined),
    'karat and weight_g are required for this sort',
  )

export type ShopsQuery = z.infer<typeof shopsQuery>
export type LocationQuery = z.infer<typeof locationQuery>

export const productsQuery = z.object({
  q: z.string().trim().min(1).max(60, 'q is too long').optional(),
  sort: z.enum(['best_selling', 'newest', 'price_asc', 'price_desc', 'offers'], 'Unknown sort').default('best_selling'),
  piece_type: z.enum(['coin', 'bar', 'jewelry'], 'Unknown piece_type').optional(),
  karat: z.enum(['24', '21', '18'], 'karat must be 24, 21 or 18').transform((k) => Number(k) as 24 | 21 | 18).optional(),
  limit: num('limit', 1, 100).default(50),
})
export type ProductsQueryInput = z.infer<typeof productsQuery>
