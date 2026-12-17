import { Router, type Request, type Response } from 'express'
import type { OffersRepo } from '../db/offers.js'
import type { ProductsRepo } from '../db/products.js'
import type { ShopsRepo } from '../db/shops.js'
import { currentUser, requireAuth, requireRole } from '../middleware/auth.js'
import type { TokenVerifier } from '../services/auth.js'
import type { PriceReader } from '../services/premium.js'
import {
  addProduct,
  deleteProduct,
  editProduct,
  listProducts,
  productSchema,
  productUpdateSchema,
} from '../services/products.js'

// HTTP only. Express 5 sends rejected promises to the error handler.
export function productsRouter(
  verify: TokenVerifier,
  shops: ShopsRepo,
  offers: OffersRepo,
  products: ProductsRepo,
  readPrice: PriceReader,
): Router {
  const router = Router()
  const shopOnly = [requireAuth(verify), requireRole('shop')]
  const deps = { shops, offers, products, readPrice }

  router.get('/shops/me/products', shopOnly, async (_req: Request, res: Response) => {
    res.json(await listProducts(deps, currentUser(res).id))
  })

  router.post('/shops/me/products', shopOnly, async (req: Request, res: Response) => {
    const input = productSchema.parse(req.body ?? {})
    res.status(201).json(await addProduct(deps, currentUser(res).id, input))
  })

  router.patch('/shops/me/products/:id', shopOnly, async (req: Request, res: Response) => {
    const changes = productUpdateSchema.parse(req.body ?? {})
    res.json(await editProduct(deps, currentUser(res).id, String(req.params['id']), changes))
  })

  router.delete('/shops/me/products/:id', shopOnly, async (req: Request, res: Response) => {
    await deleteProduct(deps, currentUser(res).id, String(req.params['id']))
    res.status(204).end()
  })

  return router
}
