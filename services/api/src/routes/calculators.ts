import { Router } from 'express'
import type { VaultRepo } from '../db/vault.js'
import { requireAuth } from '../middleware/auth.js'
import { breakEven, buySell, makingCharge } from '../services/calculators.js'
import { breakEvenSchema, buySellSchema, makingChargeSchema } from '../services/calculatorsInput.js'
import type { TokenVerifier } from '../services/auth.js'

// HTTP only. Express 5 sends rejected promises to the error handler.
export function calculatorsRouter(verify: TokenVerifier, repo: VaultRepo): Router {
  const router = Router()
  const auth = requireAuth(verify)

  router.post('/calculators/buy-sell', auth, async (req, res) => {
    res.json(await buySell(repo, buySellSchema.parse(req.body ?? {})))
  })

  router.post('/calculators/break-even', auth, async (req, res) => {
    res.json(await breakEven(repo, breakEvenSchema.parse(req.body ?? {})))
  })

  router.post('/calculators/making-charge', auth, async (req, res) => {
    res.json(await makingCharge(repo, makingChargeSchema.parse(req.body ?? {})))
  })

  return router
}