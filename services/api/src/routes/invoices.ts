import { Router } from 'express'
import type { InvoicesRepo } from '../db/invoices.js'
import type { ShopsRepo } from '../db/shops.js'
import { currentUser, requireAuth, requireRole } from '../middleware/auth.js'
import type { TokenVerifier } from '../services/auth.js'
import { invoiceSchema, issueInvoice } from '../services/invoices.js'

// HTTP only. Express 5 sends rejected promises to the error handler.
export function invoicesRouter(verify: TokenVerifier, shops: ShopsRepo, invoices: InvoicesRepo): Router {
  const router = Router()

  router.post('/shops/me/invoices', requireAuth(verify), requireRole('shop'), async (req, res) => {
    const input = invoiceSchema.parse(req.body ?? {})
    res.status(201).json(await issueInvoice(shops, invoices, currentUser(res).id, input))
  })

  return router
}
