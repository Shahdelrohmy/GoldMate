import { Router, type Request, type Response } from 'express'
import { z } from 'zod'
import type { AdminRepo } from '../db/admin.js'
import type { AdminModerationRepo } from '../db/adminModeration.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import { AppError } from '../middleware/error.js'
import {
  deleteReview, listInvoices, listQuery, listReviews, listUsers, reinstateShop, suspendShop, suspendSchema,
} from '../services/adminModeration.js'
import type { TokenVerifier } from '../services/auth.js'

// HTTP only. Admin only: the role check runs before anything reads the request.
function idParam(req: Request): string {
  const id = z.guid().safeParse(req.params['id'])
  if (!id.success) throw new AppError(404, 'not_found', 'Not found')
  return id.data
}

export function adminModerationRouter(verify: TokenVerifier, shops: AdminRepo, repo: AdminModerationRepo, now: () => Date = () => new Date()): Router {
  const router = Router()
  const admin = [requireAuth(verify), requireRole('admin')]

  router.post('/admin/shops/:id/suspend', admin, async (req: Request, res: Response) => {
    const id = idParam(req)
    const { reason } = suspendSchema.parse(req.body ?? {})
    res.json(await suspendShop(shops, repo, id, reason))
  })
  router.post('/admin/shops/:id/reinstate', admin, async (req: Request, res: Response) => {
    res.json(await reinstateShop(shops, repo, idParam(req)))
  })
  router.get('/admin/users', admin, async (req: Request, res: Response) => {
    res.json(await listUsers(repo, listQuery.parse(req.query).limit))
  })
  router.get('/admin/invoices', admin, async (req: Request, res: Response) => {
    res.json(await listInvoices(repo, listQuery.parse(req.query).limit, now()))
  })
  router.get('/admin/reviews', admin, async (req: Request, res: Response) => {
    res.json(await listReviews(repo, listQuery.parse(req.query).limit))
  })
  router.delete('/admin/reviews/:id', admin, async (req: Request, res: Response) => {
    await deleteReview(repo, idParam(req))
    res.status(204).end()
  })
  return router
}
