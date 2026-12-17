import { z } from 'zod'

// Bodies of the review endpoints. Rules: ReviewInput and /shops/me/reviews/{id}/reply in contracts/openapi.yaml.

export const reviewInputSchema = z
  .object({
    rating: z
      .number('rating must be a whole number from 1 to 5')
      .int('rating must be a whole number from 1 to 5')
      .min(1, 'rating must be a whole number from 1 to 5')
      .max(5, 'rating must be a whole number from 1 to 5'),
    comment: z.string('comment must be text').trim().max(1000, 'comment is too long').nullable().optional(),
  })
  // A missing, null or empty comment is saved as null.
  .transform((v) => ({ rating: v.rating, comment: v.comment ? v.comment : null }))

export type ReviewInput = z.infer<typeof reviewInputSchema>

export const replySchema = z.object({
  reply: z.string('reply is required').trim().min(1, 'reply is required').max(1000, 'reply is too long'),
})