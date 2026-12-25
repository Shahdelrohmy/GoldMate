import { Router, type Request, type Response } from 'express'
import { rateLimit } from '../middleware/rateLimit.js'
import { getShop, listShopProducts, type MarketplaceDeps } from '../services/marketplace.js'
import { guestOrder, guestOrderSchema, type OrdersDeps } from '../services/orders.js'
import { STOREFRONT_HTML } from '../services/storefrontPage.js'

// A public page per shop: a link or QR the shop gives its customers. No sign-in. Only the fields every signed-in user
// can already see in the Marketplace are public (never the license, the owner, or invoices). Orders are rate limited.
export function publicRouter(market: MarketplaceDeps, orders?: OrdersDeps): Router {
  const router = Router()

  router.get('/s/:id', (_req: Request, res: Response) => {
    // The page builds everything with textContent (never innerHTML), and the policy blocks any other script source.
    res.set('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src https: data:; connect-src 'self'")
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('Referrer-Policy', 'no-referrer')
    res.type('html').send(STOREFRONT_HTML)
  })

  router.get('/public/shops/:id', rateLimit(120, 60_000), async (req: Request, res: Response) => {
    const id = String(req.params['id'])
    const shop = await getShop(market, id, {})
    const products = await listShopProducts(market, id)
    res.json({
      shop: { id: shop.id, name: shop.name, address: shop.address, phone: shop.phone, rating: shop.rating, reviews_count: shop.reviews_count, active_offer: shop.active_offer },
      products,
    })
  })

  if (orders) {
    router.post('/public/shops/:id/orders', rateLimit(10, 10 * 60_000), async (req: Request, res: Response) => {
      res.status(201).json(await guestOrder(orders, String(req.params['id']), guestOrderSchema.parse(req.body ?? {})))
    })
  }
  return router
}
