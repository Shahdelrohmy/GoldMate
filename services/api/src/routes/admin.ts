import { Router, type Request, type Response } from 'express'
import { z } from 'zod'
import type { AdminRepo } from '../db/admin.js'
import { currentUser, requireAuth, requireRole } from '../middleware/auth.js'
import { AppError } from '../middleware/error.js'
import { addRange, changeRange, listRanges, removeRange } from '../services/adminPriceRanges.js'
import { getSetting, saveSetting } from '../services/adminSettings.js'
import { approveShop, getShop, listShops, listShopsSchema, rejectShop, rejectShopSchema } from '../services/adminShops.js'
import type { TokenVerifier } from '../services/auth.js'

// HTTP only. Every route here is admin only: the role check runs before anything reads the request.

/** A badly formed id cannot exist: 404, not a database error. */
function idParam(req: Request): string {
  const id = z.guid().safeParse(req.params['id'])
  if (!id.success) throw new AppError(404, 'not_found', 'Not found')
  return id.data
}

export function adminRouter(verify: TokenVerifier, repo: AdminRepo): Router {
  const router = Router()
  const admin = [requireAuth(verify), requireRole('admin')]

  router.get('/admin/shops', admin, async (req: Request, res: Response) => {
    const { status } = listShopsSchema.parse(req.query)
    res.json(await listShops(repo, status))
  })

  router.get('/admin/shops/:id', admin, async (req: Request, res: Response) => {
    res.json(await getShop(repo, idParam(req)))
  })

  router.post('/admin/shops/:id/approve', admin, async (req: Request, res: Response) => {
    res.json(await approveShop(repo, idParam(req)))
  })

  router.post('/admin/shops/:id/reject', admin, async (req: Request, res: Response) => {
    const id = idParam(req)
    const { reason } = rejectShopSchema.parse(req.body ?? {})
    res.json(await rejectShop(repo, id, reason))
  })

  router.get('/admin/settings/:key', admin, async (req: Request, res: Response) => {
    res.json(await getSetting(repo, String(req.params['key'])))
  })

  router.put('/admin/settings/:key', admin, async (req: Request, res: Response) => {
    res.json(await saveSetting(repo, String(req.params['key']), req.body ?? {}, currentUser(res).id))
  })

  router.get('/admin/price-ranges', admin, async (_req: Request, res: Response) => {
    res.json(await listRanges(repo))
  })

  router.post('/admin/price-ranges', admin, async (req: Request, res: Response) => {
    res.status(201).json(await addRange(repo, req.body ?? {}))
  })

  router.patch('/admin/price-ranges/:id', admin, async (req: Request, res: Response) => {
    res.json(await changeRange(repo, idParam(req), req.body ?? {}))
  })

  router.delete('/admin/price-ranges/:id', admin, async (req: Request, res: Response) => {
    await removeRange(repo, idParam(req))
    res.status(204).end()
  })

  return router
}
