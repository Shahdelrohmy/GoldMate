import { Router } from 'express'
import type { InvoicesRepo } from '../db/invoices.js'
import type { ShopsRepo } from '../db/shops.js'
import type { VaultRepo } from '../db/vault.js'
import type { ZakatRepo } from '../db/zakat.js'
import { currentUser, requireAuth, requireRole } from '../middleware/auth.js'
import type { TokenVerifier } from '../services/auth.js'
import { invoiceSchema, issueInvoice, redeemInvoice, redeemSchema } from '../services/invoices.js'
import { refreshHawlAfterVaultChange } from '../services/zakat.js'

// HTTP only. Express 5 sends rejected promises to the error handler.
export function invoicesRouter(
  verify: TokenVerifier,
  shops: ShopsRepo,
  invoices: InvoicesRepo,
  vault?: VaultRepo,
  zakat?: ZakatRepo,
): Router {
  const router = Router()

  router.post('/shops/me/invoices', requireAuth(verify), requireRole('shop'), async (req, res) => {
    const input = invoiceSchema.parse(req.body ?? {})
    res.status(201).json(await issueInvoice(shops, invoices, currentUser(res).id, input))
  })

  // Any signed-in user scans: the piece goes to the Vault of the token's user.
  if (vault) {
    router.post('/vault/redeem-qr', requireAuth(verify), async (req, res) => {
      const userId = currentUser(res).id
      const { token } = redeemSchema.parse(req.body ?? {})
      const record = await redeemInvoice(invoices, vault, userId, token)
      await refreshHawlAfterVaultChange(vault, zakat, userId)
      res.status(201).json(record)
    })
  }

  return router
}
