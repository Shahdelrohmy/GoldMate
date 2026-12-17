import { Router, type Request, type Response } from 'express'
import type { ReviewsRepo } from '../db/reviews.js'
import type { ShopsRepo } from '../db/shops.js'
import { currentUser, requireAuth, requireRole } from '../middleware/auth.js'
import type { TokenVerifier } from '../services/auth.js'
import {
  getMyReview,
  listMarketplaceReviews,
  listShopReviews,
  replyToReview,
  saveMyReview,
} from '../services/reviews.js'
import { replySchema, reviewInputSchema } from '../services/reviewsInput.js'

// HTTP only. Express 5 sends rejected promises to the error handler.
export function reviewsRouter(verify: TokenVerifier, shops: ShopsRepo, reviews: ReviewsRepo): Router {
  const router = Router()
  const auth = requireAuth(verify)
  const shopOnly = [auth, requireRole('shop')]

  router.get('/shops/me/reviews', shopOnly, async (_req: Request, res: Response) => {
    res.json(await listShopReviews(shops, reviews, currentUser(res).id))
  })

  router.put('/shops/me/reviews/:id/reply', shopOnly, async (req: Request, res: Response) => {
    const input = replySchema.parse(req.body ?? {})
    res.json(await replyToReview(shops, reviews, currentUser(res).id, String(req.params['id']), input))
  })

  router.get('/marketplace/shops/:id/reviews', auth, async (req: Request, res: Response) => {
    res.json(await listMarketplaceReviews(reviews, String(req.params['id']), currentUser(res).id))
  })

  router.get('/marketplace/shops/:id/reviews/me', auth, async (req: Request, res: Response) => {
    res.json(await getMyReview(reviews, String(req.params['id']), currentUser(res).id))
  })

  router.put('/marketplace/shops/:id/reviews/me', auth, async (req: Request, res: Response) => {
    const input = reviewInputSchema.parse(req.body ?? {})
    res.status(200).json(await saveMyReview(reviews, String(req.params['id']), currentUser(res).id, input))
  })

  return router
}
