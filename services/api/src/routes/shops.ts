import { Router } from 'express'
import type { ShopsRepo } from '../db/shops.js'
import { currentUser, requireAuth } from '../middleware/auth.js'
import type { TokenVerifier } from '../services/auth.js'
import { getMyShop, registerShop, updateMyShop } from '../services/shops.js'
import { parseShopInput, parseShopUpdate } from '../services/shopsInput.js'

// HTTP only. Express 5 sends rejected promises to the error handler.
// Any signed-in user may register a shop: the role stays `individual` until the Admin approves.
export function shopsRouter(verify: TokenVerifier, repo: ShopsRepo): Router {
  const router = Router()

  // The owner is the token's user, never a field of the body.
  router.post('/shops', requireAuth(verify), async (req, res) => {
    const user = currentUser(res)
    const input = parseShopInput(req.body ?? {}, user.id)
    res.status(201).json(await registerShop(repo, user.id, input))
  })

  router.get('/shops/me', requireAuth(verify), async (_req, res) => {
    res.json(await getMyShop(repo, currentUser(res).id))
  })

  router.patch('/shops/me', requireAuth(verify), async (req, res) => {
    const user = currentUser(res)
    const input = parseShopUpdate(req.body ?? {}, user.id)
    res.json(await updateMyShop(repo, user.id, input))
  })

  return router
}