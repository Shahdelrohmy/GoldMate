import { Router, type Request, type Response } from 'express'
import { requireAuth } from '../middleware/auth.js'
import type { TokenVerifier } from '../services/auth.js'
import { getProduct, getShop, listDeals, listShopProducts, listShops, type MarketplaceDeps } from '../services/marketplace.js'
import { locationQuery, shopsQuery } from '../services/marketplaceInput.js'

// HTTP only. Any signed-in user may browse. The user's location is used for this answer only, never stored.
export function marketplaceRouter(verify: TokenVerifier, deps: MarketplaceDeps): Router {
  const router = Router()
  const signedIn = requireAuth(verify)

  router.get('/marketplace/shops', signedIn, async (req: Request, res: Response) => {
    res.json(await listShops(deps, shopsQuery.parse(req.query)))
  })

  router.get('/marketplace/deals', signedIn, async (req: Request, res: Response) => {
    res.json(await listDeals(deps, locationQuery.parse(req.query)))
  })

  router.get('/marketplace/shops/:id', signedIn, async (req: Request, res: Response) => {
    res.json(await getShop(deps, String(req.params['id']), locationQuery.parse(req.query)))
  })

  router.get('/marketplace/shops/:id/products', signedIn, async (req: Request, res: Response) => {
    res.json(await listShopProducts(deps, String(req.params['id'])))
  })

  router.get('/marketplace/products/:id', signedIn, async (req: Request, res: Response) => {
    res.json(await getProduct(deps, String(req.params['id'])))
  })

  return router
}
