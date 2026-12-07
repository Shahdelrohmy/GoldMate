import { Router } from 'express'
import type { PriceRangesRepo } from '../db/priceRanges.js'
import type { VaultRepo } from '../db/vault.js'
import { requireAuth } from '../middleware/auth.js'
import type { TokenVerifier } from '../services/auth.js'
import { priceCheck, priceCheckSchema } from '../services/priceCheck.js'

// HTTP only. Express 5 sends rejected promises to the error handler.
export function priceCheckRouter(verify: TokenVerifier, vaultRepo: VaultRepo, rangesRepo: PriceRangesRepo): Router {
  const router = Router()

  router.post('/price-check', requireAuth(verify), async (req, res) => {
    res.json(await priceCheck(vaultRepo, rangesRepo, priceCheckSchema.parse(req.body ?? {})))
  })

  return router
}
