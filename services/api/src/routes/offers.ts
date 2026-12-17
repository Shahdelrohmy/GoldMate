import { Router, type Request, type Response } from 'express'
import type { OffersRepo } from '../db/offers.js'
import type { ShopsRepo } from '../db/shops.js'
import { currentUser, requireAuth, requireRole } from '../middleware/auth.js'
import type { TokenVerifier } from '../services/auth.js'
import { endOffer, listOffers, offerSchema, startOffer } from '../services/offers.js'

// HTTP only. Express 5 sends rejected promises to the error handler.
export function offersRouter(verify: TokenVerifier, shops: ShopsRepo, offers: OffersRepo): Router {
  const router = Router()
  const shopOnly = [requireAuth(verify), requireRole('shop')]

  router.get('/shops/me/offers', shopOnly, async (_req: Request, res: Response) => {
    res.json(await listOffers(shops, offers, currentUser(res).id))
  })

  router.post('/shops/me/offers', shopOnly, async (req: Request, res: Response) => {
    const input = offerSchema.parse(req.body ?? {})
    res.status(201).json(await startOffer(shops, offers, currentUser(res).id, input))
  })

  router.delete('/shops/me/offers/:id', shopOnly, async (req: Request, res: Response) => {
    await endOffer(shops, offers, currentUser(res).id, String(req.params['id']))
    res.status(204).end()
  })

  return router
}
