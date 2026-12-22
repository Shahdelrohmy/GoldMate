import { Router, type Request, type Response } from 'express'
import type { AdminStatsRepo } from '../db/adminStats.js'
import { requireAuth, requireRole } from '../middleware/auth.js'
import type { TokenVerifier } from '../services/auth.js'
import { getAdminStats } from '../services/adminStats.js'

// HTTP only. Admin only: the role check runs before anything reads the database.
export function adminStatsRouter(verify: TokenVerifier, repo: AdminStatsRepo, now: () => Date = () => new Date()): Router {
  const router = Router()
  router.get('/admin/stats', requireAuth(verify), requireRole('admin'), async (_req: Request, res: Response) => {
    res.json(await getAdminStats(repo, now()))
  })
  return router
}
