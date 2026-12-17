import { Router, type Request, type Response } from 'express'
import type { OffersRepo } from '../db/offers.js'
import type { ShopsRepo } from '../db/shops.js'
import { currentUser, requireAuth, requireRole } from '../middleware/auth.js'
import type { TokenVerifier } from '../services/auth.js'
import { getPriceBoard, premiumSchema, setPremium, type PriceReader } from '../services/premium.js'

// HTTP only. Express 5 sends rejected promises to the error handler.
export function premiumRouter(
  verify: TokenVerifier,
  shops: ShopsRepo,
  offers: OffersRepo,
  readPrice: PriceReader,
): Router {
  const router = Router()
  const shopOnly = [requireAuth(verify), requireRole('shop')]

  router.put('/shops/me/premium', shopOnly, async (req: Request, res: Response) => {
    const premium = premiumSchema.parse(req.body ?? {})
    res.json(await setPremium(shops, currentUser(res).id, premium))
  })

  router.get('/shops/me/price-board', shopOnly, async (_req: Request, res: Response) => {
    res.json(await getPriceBoard(shops, offers, readPrice, currentUser(res).id))
  })

  return router
}
