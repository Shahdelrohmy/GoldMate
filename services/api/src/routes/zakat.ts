import { Router } from 'express'
import type { VaultRepo } from '../db/vault.js'
import type { ZakatRepo } from '../db/zakat.js'
import { currentUser, requireAuth } from '../middleware/auth.js'
import type { TokenVerifier } from '../services/auth.js'
import { getZakatStatus } from '../services/zakat.js'

// HTTP only. Express 5 sends rejected promises to the error handler.
export function zakatRouter(verify: TokenVerifier, vaultRepo: VaultRepo, zakatRepo: ZakatRepo): Router {
  const router = Router()

  router.get('/zakat/status', requireAuth(verify), async (_req, res) => {
    res.json(await getZakatStatus(vaultRepo, zakatRepo, currentUser(res).id))
  })

  return router
}