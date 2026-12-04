import { Router } from 'express'
import type { SupabaseClient } from '@supabase/supabase-js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import type { TokenVerifier } from '../services/auth.js'
import { manualPriceSchema, saveManualPrice } from '../services/manualPrice.js'

// HTTP only. Express 5 sends rejected promises to the error handler.
export function adminPricesRouter(verify: TokenVerifier, supabase: SupabaseClient): Router {
  const router = Router()

  // Role check first: a non-admin gets 403 whatever the body is.
  router.post('/admin/prices/manual', requireAuth(verify), requireRole('admin'), async (req, res) => {
    const input = manualPriceSchema.parse(req.body ?? {})
    res.status(201).json(await saveManualPrice(supabase, input))
  })

  return router
}