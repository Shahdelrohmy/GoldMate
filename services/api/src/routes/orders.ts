import { Router, type Request, type Response } from 'express'
import { z } from 'zod'
import type { ShopsRepo } from '../db/shops.js'
import { currentUser, requireAuth, requireRole } from '../middleware/auth.js'
import { requireApprovedShop } from '../services/approvedShop.js'
import type { TokenVerifier } from '../services/auth.js'
import { advanceOrder, cancelOrder, createOrder, createOrderSchema, listMyOrders, listShopOrders, payOrder, paySchema, type OrdersDeps } from '../services/orders.js'

// HTTP only. Customers (any signed-in user) order and pay; the approved shop sees its orders and moves them forward.
export function ordersRouter(verify: TokenVerifier, shops: ShopsRepo, deps: OrdersDeps): Router {
  const router = Router()
  const signedIn = requireAuth(verify)
  const shopOnly = [requireAuth(verify), requireRole('shop')]
  const id = (req: Request) => String(req.params['id'])

  router.post('/orders', signedIn, async (req: Request, res: Response) => {
    res.status(201).json(await createOrder(deps, currentUser(res).id, createOrderSchema.parse(req.body ?? {})))
  })
  router.get('/orders', signedIn, async (_req: Request, res: Response) => {
    res.json(await listMyOrders(deps, currentUser(res).id))
  })
  router.post('/orders/:id/pay', signedIn, async (req: Request, res: Response) => {
    res.json(await payOrder(deps, currentUser(res).id, id(req), paySchema.parse(req.body ?? {})))
  })
  router.post('/orders/:id/cancel', signedIn, async (req: Request, res: Response) => {
    res.json(await cancelOrder(deps, currentUser(res).id, id(req)))
  })

  router.get('/shops/me/orders', shopOnly, async (_req: Request, res: Response) => {
    const shop = await requireApprovedShop(shops, currentUser(res).id)
    res.json(await listShopOrders(deps, shop.id))
  })
  router.post('/shops/me/orders/:id/status', shopOnly, async (req: Request, res: Response) => {
    const shop = await requireApprovedShop(shops, currentUser(res).id)
    const { status } = z.object({ status: z.enum(['ready', 'completed'], 'status must be ready or completed') }).parse(req.body ?? {})
    res.json(await advanceOrder(deps, shop.id, id(req), status))
  })
  return router
}
