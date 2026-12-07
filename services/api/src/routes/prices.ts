import { Router } from 'express'
import type { SupabaseClient } from '@supabase/supabase-js'
import { z } from 'zod'
import { requireAuth } from '../middleware/auth.js'
import type { TokenVerifier } from '../services/auth.js'
import { getLatestPriceSnapshot, getPriceHistory } from '../services/prices.js'

// ?karat=24|21|18&range=1W|1M|3M|1Y. Anything else is a 400 validation_failed.
const historyQuerySchema = z.object({
  karat: z
    .enum(['24', '21', '18'])
    .transform((value) => (value === '24' ? 24 : value === '21' ? 21 : 18)),
  range: z.enum(['1W', '1M', '3M', '1Y']),
})

export function pricesRouter(
  verifyToken: TokenVerifier,
  supabase: SupabaseClient,
): Router {
  const router = Router()

  router.get(
    '/prices/latest',
    requireAuth(verifyToken),
    async (_req, res, next) => {
      try {
        const snapshot = await getLatestPriceSnapshot(supabase)
        res.status(200).json(snapshot)
      } catch (error) {
        next(error)
      }
    },
  )

  router.get(
    '/prices/history',
    requireAuth(verifyToken),
    async (req, res, next) => {
      try {
        const { karat, range } = historyQuerySchema.parse(req.query)
        const history = await getPriceHistory(supabase, karat, range)
        res.status(200).json(history)
      } catch (error) {
        next(error)
      }
    },
  )

  return router
}