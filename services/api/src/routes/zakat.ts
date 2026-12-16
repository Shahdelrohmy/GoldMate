import { Router } from 'express'
import type { VaultRepo } from '../db/vault.js'
import type { ZakatRepo } from '../db/zakat.js'
import { currentUser, requireAuth } from '../middleware/auth.js'
import type { TokenVerifier } from '../services/auth.js'
import { getZakatStatus, recordZakatPayment } from '../services/zakat.js'
import { zakatPaymentSchema } from '../services/zakatInput.js'

// HTTP only. Express 5 sends rejected promises to the error handler.
export function zakatRouter(verify: TokenVerifier, vaultRepo: VaultRepo, zakatRepo: ZakatRepo): Router {
  const router = Router()

  router.get('/zakat/status', requireAuth(verify), async (_req, res) => {
    res.json(await getZakatStatus(vaultRepo, zakatRepo, currentUser(res).id))
  })

  // The user id comes from the token only, never from the body.
  router.post('/zakat/payments', requireAuth(verify), async (req, res) => {
    const input = zakatPaymentSchema.parse(req.body ?? {})
    res.status(201).json(await recordZakatPayment(vaultRepo, zakatRepo, currentUser(res).id, input))
  })

  return router
}